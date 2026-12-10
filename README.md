# MIS System

A React/Vite frontend and Node/Express/MongoDB backend with JWT authentication, role-based master permissions, and responsive master navigation.

## Recent master updates
- Master navigation uses compact grouped submenu entries with divider lines.
- Client master: name, group (Client Group Co.), status, address, state, contact mobile, email and GST number.
- Sub-Activity: searchable Activity and HSN/SAC selectors.
- Assignment Class: four default classes are seeded automatically. Admins can add additional classes.
- HSN/SAC: manual code entry with description, code type and GST rates; Excel/CSV and selectable-text PDF import is available from the HSN/SAC page. Excel/CSV should include Code, Description, GST Rate and preferably Code Type (HSN/SAC). PDF import expects rows in `code description rate` format; scanned/image-only PDFs require OCR and are not parsed by this import.
- Designation: searchable Department selector.
- Employee: name, class, designation, department, qualification, DOB, DOJ, article start date, bank account number, bank name and work time. Only ADMIN can create, edit or deactivate employee master records; employee bank account number is returned only to admins.

## Backend
```bash
cd backend
npm install
copy .env.example .env
# Set MONGODB_URI, JWT_SECRET and admin credentials in .env
npm run dev
```

## Frontend
```bash
cd frontend
npm install
copy .env.example .env
# Set VITE_API_URL=http://localhost:5000/api
npm run dev
```

Default local frontend: http://localhost:5173

Change the example admin password and JWT secret before deployment. The HSN/SAC importer currently handles tabular Excel/CSV and text-based PDFs; it does not OCR scanned PDFs. Validate imported tax rates against your approved tax master before using them for billing.
