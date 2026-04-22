from typing import Literal

from pydantic import BaseModel, Field


OrderStatus = Literal["pending", "confirmed", "delivered", "cancelled"]


class ContactCreate(BaseModel):
    name: str = Field(min_length=2)
    phone: str = ""
    message: str = Field(min_length=3)


class CartItemInput(BaseModel):
    product_id: int
    quantity: int = Field(ge=1)


class OrderCreate(BaseModel):
    customer_name: str = Field(min_length=2)
    customer_phone: str = Field(min_length=6)
    delivery_address: str = Field(min_length=5)
    items: list[CartItemInput] = Field(min_length=1)


class AdminLogin(BaseModel):
    email: str
    password: str


class AdminPasswordResetRequest(BaseModel):
    email: str


class AdminPasswordResetConfirm(BaseModel):
    access_token: str = Field(min_length=1)
    password: str = Field(min_length=8)


class AdminSession(BaseModel):
    token: str
    email: str


class StatusUpdate(BaseModel):
    status: OrderStatus


class UserAuth(BaseModel):
    email: str
    password: str


class UserSession(BaseModel):
    id: str
    email: str
    access_token: str
