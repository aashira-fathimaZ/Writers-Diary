from pydantic import BaseModel, EmailStr, Field, SecretStr


class RegisterRequest(BaseModel):
    email: EmailStr
    password: SecretStr = Field(
        min_length=15,
        max_length=128
    )


class LoginRequest(BaseModel):
    email: EmailStr
    password: SecretStr = Field(
        min_length=1,
        max_length=128
    )


class MessageResponse(BaseModel):
    message: str