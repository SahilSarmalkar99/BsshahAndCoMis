# MIS System — Admin and Employee Access

This project contains:
- `backend/` Node.js + Express + MongoDB API
- `frontend/` React + Vite portal

## Backend
```bash
cd backend
npm install
copy .env.example .env
# Edit .env and set MONGODB_URI, JWT_SECRET, ADMIN_EMAIL and ADMIN_PASSWORD
npm run dev
```
The first startup creates the bootstrap administrator if the email does not already exist.

## Frontend
```bash
cd frontend
npm install
copy .env.example .env
npm run dev
```
Open http://localhost:5173

## Access flow
1. Admin signs in using bootstrap credentials from backend `.env`.
2. Admin opens Employee access and creates employee login accounts.
3. Admin assigns section permissions. Read controls whether a section appears in the employee navigation; Create, Update and Delete control available actions.
4. Backend middleware independently checks every master API request. Hiding a menu item is not the security boundary.

## Important production checklist
- Replace the bootstrap password and use a long random JWT_SECRET.
- Use HTTPS, restrict CORS to the real frontend origin, and use a managed MongoDB deployment with backups.
- Add login rate limiting, audit logging, password reset, MFA and account lifecycle policies before production.
- Do not commit `.env` files.
