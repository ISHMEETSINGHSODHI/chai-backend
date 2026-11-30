import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { User } from "../models/users.model.js";
import { uploadOnCloudinary } from "../utils/cloudinary.js";
import { ApiREsponse } from "../utils/ApiREsponse.js";
import { verify } from "jsonwebtoken";

const generateAccessandRefreshTokens = async (userId) => {
//   console.log("ENV CHECK:", !!process.env.ACCESS_TOKEN_SECRET, !!process.env.REFRESH_TOKEN_SECRET, process.env.ACCESS_TOKEN_EXPIRY, process.env.REFRESH_TOKEN_EXPIRY);
  try {
    const user = await User.findById(userId);
    const accessToken = user.generateAccessToken();
    const refreshToken = user.generateRefreshToken();

    user.refreshToken = refreshToken;
    await user.save({ validateBeforeSave: false });

    return { accessToken, refreshToken };
  } catch (error) {
    console.log("TOKEN ERROR:", error);
    throw new ApiError(500, "Something went wrong while generating the refresh and access token");
  }
};

const registerUser = asyncHandler(async (req, res) => {
  const { username, email, fullname, password } = req.body;

  if ([fullname, email, password, username].some((field) => !field || field.trim() === "")) {
    throw new ApiError(400, "All fields are required");
  }

  const existedUser = await User.findOne({ $or: [{ username }, { email }] });
  if (existedUser) {
    throw new ApiError(409, "User with email or username already exists");
  }

  const avatarLocalPath = req.files?.avatar?.[0]?.path;
  const coverImageLocalPath = req.files?.coverImage?.[0]?.path;

  if (!avatarLocalPath) {
    throw new ApiError(400, "Avatar file is required");
  }

  const avatar = await uploadOnCloudinary(avatarLocalPath);
  const coverImage = coverImageLocalPath
    ? await uploadOnCloudinary(coverImageLocalPath)
    : null;

  if (!avatar) {
    throw new ApiError(400, "Avatar upload failed");
  }

  const user = await User.create({
    fullname,
    avatar: avatar.url,
    coverImage: coverImage?.url || "",
    email,
    password,
    username: username.toLowerCase(),
  });

  const createdUser = await User.findById(user._id).select("-password -refreshToken");
  if (!createdUser) {
    throw new ApiError(500, "Something went wrong while registering the user");
  }

  return res
    .status(201)
    .json(new ApiREsponse(201, createdUser, "User registered successfully"));
});

const loginUser = asyncHandler(async (req, res) => {
  const { email, username, password } = req.body;

  if (!username && !email) {
    throw new ApiError(400, "Username or email is required");
  }

  const user = await User.findOne({ $or: [{ username }, { email }] });
  if (!user) {
    throw new ApiError(404, "User does not exist");
  }

  const isPasswordValid = await user.isPasswordCorrect(password);
  if (!isPasswordValid) {
    throw new ApiError(401, "Invalid user credentials");
  }

  const { accessToken, refreshToken } = await generateAccessandRefreshTokens(user._id);

  const loggedInUser = await User.findById(user._id).select("-password -refreshToken");

  const options = { httpOnly: true, secure: true };

  return res
    .status(200)
    .cookie("accessToken", accessToken, options)
    .cookie("refreshToken", refreshToken, options)
    .json(
      new ApiREsponse(
        200,
        { user: loggedInUser, accessToken, refreshToken },
        "User logged in successfully"
      )
    );
});

const logoutUser = asyncHandler(async (req, res) => {
  await User.findByIdAndUpdate(
    req.user._id,
    { $unset: { refreshToken: 1 } },
    { new: true }
  );

  const options = { httpOnly: true, secure: true };

  return res
    .status(200)
    .clearCookie("accessToken", options)
    .clearCookie("refreshToken", options)
    .json(new ApiREsponse(200, {}, "User logged out"));
});

const refreshAcessToken = asyncHandler(async(res,req)=> {
  const incomingRefrehToken = req.cookie.refreshToken || req.body.refreshToken
if (!incomingRefrehToken) {
  throw new ApiError(401,"unauthorized request ")
}


try {
  const decodedToken = jwt.verify(
    incomingRefrehToken,
    process.env.REFRESH_TOKEN_SECRET
  )
  const user = await User.findById(decodedToken?._id)
  
  
  if (!user) {
    throw new ApiError(401,"Invalid Refresh Token ")
  } 
  
  if (incomingRefrehToken    !== user?.refreshAcessToken ) {
    throw new ApiError (401,"Refresh Token is Expired or Used ")
  }
  
  const options ={
    httpOnly: true,
    secure: true 
  }
  
    const {accessToken,newRefreshToken}=await generateAccessandRefreshTokens(user._id)
  
  return res 
     .status(200)
     .cookie(accessToken,accessToken,options )
     .cookie(refreshToken,newRefreshToken,options )
     .json (
      new ApiREsponse(
        200,
        {accessToken,refreshToken:newRefreshToken},
        "Access Token Refreshed "
      )
     )
  
} catch (error) {
  throw new ApiError(401,error?.message || " Invalid Refresh Token ")
}
})

const changeCurrentPassword = asyncHandler(async(req,res)=> {


  const {oldPassword,newPassword,confirmPassword } = req.body
  
  if (!(newPassword === confirmPassword)){
    throw new ApiError (400,"The Confirm Password and the New Password is not Same  ")
  }
  const user = await User.findById(req.user?._id)
  const isPasswordCorrect  =await user.isPasswordCorrect(oldPassword)

  if (!isPasswordCorrect) {
    throw new ApiError (400,{},"The Old Password is incorrect or Invalid Old Password ")
    
  }
   user.password =newPassword
    await user.save({validateBeforeSave:false})
    return res.status(200)
    .json(
      new ApiREsponse (200,{},"Password Changed Sucessfully ")
    )


  })
    const getCurrentuser = asyncHandler(async (req,res)=> {
          return res 
          .status(200)
          .json (200, req.user ,"Current User feched Sucessfully ")
    })
    
    const changeUserAccountInfo = asyncHandler(async(req,req) =>{
    const {fullName ,email ,} = req.body 
    if (!fullName || !email ) {
      throw new ApiError(400 , "You haven't entered the email or username Al the feids are required ")
      
    }
    const user = User.findByIdAndUpdate
    (
      res.user?._id,
    {
      $set: {
        fullName:fullName,
        email: email,
      }
    },
    {new :true  }
    ).select(-password) // just to delete the field you want to get things removed in the DB 
  return res
  .status(200)
  .json (
    new ApiREsponse (200,User,"account detail updated sucessfully ")
  )
 })

  //   production tip for changing the images or tags make sure we have different controllers that is we dont want to send all the data again to the DB  
const updatedAvatarCoverImage  = asyncHandler(async (req,res)=> {
 const avatarLocalPath = req.file?.path 
 if (!updatedAvatarCoverImage) {
  throw new ApiError(400, "Avatar file is missing ")
 }
 const avatar = await uploadOnCloudinary 
 (avatarLocalPath)
 
 if (!avatar.url) {
  throw new ApiError (400,"Error while upladong the avatar ")
 }
 const user = await User.findByIdAndUpdate(
  req.user?._id,
  {
    $set: {
      avatar: avatar.url
    },
    
  },
  { new:true }
 ).select(-password)
 return res
.status(200)
.json(
  new ApiREsponse(200, user, "Avatar Image is updated Sucessfully " )
)
}) 


const updateUserCoverImage = asyncHandler(async(req,res)=> {

  const coverLocalImagePath  =req.file?.path 

  if (!coverLocalImagePath) {
    throw new ApiError (400,"Cover Image is not attached /Empty field ")
  } 
  const coverImage = uploadOnCloudinary
  (coverLocalImagePath)

  if (!coverImage.url) {
    throw new ApiError(400,"Error While uplading the cover Image ")    
  }
  const user = await findByIdAndUpdate (
    req.user?._id,
    { 
      $set : {
        coverImage : coverImage.url
      }

    },{new :true}
  ).select(-password)

return res
.status(200)
.json(
  new ApiREsponse (200,user ,"cover image updated sucessfully ")
)
})
 

const getUserChanelProfile = asyncHandler(async(req,res)=> {
  const {username} = req.params 
  if (!username?.trim) {
    throw new ApiError (400,"user does not exist // or profile pecture dont exist app apna dekh lo bhai ")
    
  }
  // User.find({username})
  const channel = await User.aggregate([{
    $match : {
      username:username?.toLowerCase()
    }
  },{
      $lookup : {
      from : "Subscription",
      foreignField: "channel",
      localField: "_id",
      as: "subscribers"
    }
  },  {
         $lookup : {
        from : "Subscription",
        foreignField: "subscribers",
        localField: "_id",
        as: "subscribedTo"
      },
    },
      
    {
        $addFields : 
        { 
          subscriptionCount : {
            $size : "$subscriber "
          },
          channelsSubscribedToCount : {
            $size : "$subscribedTo"
          },
          isSubscribed : {
            $cond : {
              if:{$in: [req.user?._id, "$subscribers.subscriber"]},
              then: true ,
              else: false
            }
          }
        }
    },{
      $project : {
        fullName:1,
        username:1,
        subscriptionCount:1,
        channelsSubscribedToCount:1,
        isSubscribed:1,
        avatar:1,
        coverImage:1,
        email:1 
         
      }
    }
  ])
  if (!channel?.length) {
    throw new ApiError(404 , "Channel Does'nt exist my friend " ) // bas kar de mere ko apne ghar jana hai 😒
    
  }
  return res 
  .status(200 )
  .json(
    new ApiREsponse(200,channel[0],"User Channel feched sucessfully ")
   )
})

export { 
  registerUser, 
  loginUser,
  logoutUser,
  refreshAcessToken,
  changeCurrentPassword,
  getCurrentuser,
  changeUserAccountInfo,
  updatedAvatarCoverImage,
  updateUserCoverImage,
  getUserChanelProfile};