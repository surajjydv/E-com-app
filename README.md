# FreshMart – Modern Grocery Store

This project has been migrated from a static HTML/JS/CSS site to a modern full-stack application.

## 📁 Project Structure

- `backend/`: FastAPI application (Python)
- `frontend/`: React + Vite + TypeScript application (TSX)

## 🚀 How to Run

### 1. Backend (FastAPI)
The backend is already set up with a virtual environment.
```powershell
cd backend
.\venv\Scripts\activate
uvicorn main:app --reload
```
API will be available at `http://127.0.0.1:8000`.

### 2. Frontend (React)
You need Node.js installed to run the frontend.
If you get an error saying `npm` is not recognized, please [install Node.js](https://nodejs.org/).

Once installed:
```powershell
cd frontend
npm install
npm run dev
```
Store will be available at `http://localhost:5173`.

## 🛠 Features
- **FastAPI**: Handles orders, products, and admin dashboard logic.
- **React + TSX**: Modern, type-safe frontend with premium design.
- **Supabase**: Integrated for database and authentication.
- **Premium CSS**: Dark/Light gradients, glassmorphism, and responsive layout.
