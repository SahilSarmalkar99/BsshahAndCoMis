# MIS Frontend

React + Vite employee/admin portal.

## Setup

```bash
npm install
cp .env.example .env
npm run dev
```

Frontend defaults to `http://localhost:5173` and API `http://localhost:5000/api`.

## Features
- Admin and employee sign-in.
- Admin can create employee accounts, set/reset passwords, disable accounts and assign per-module Read/Create/Update/Delete permissions.
- Employee navigation only shows modules with Read permission.
- Master list/create/edit/deactivate screens follow permissions.
- API calls include JWT bearer token; backend independently enforces permissions.

Set `VITE_API_URL` if the backend is hosted elsewhere.
