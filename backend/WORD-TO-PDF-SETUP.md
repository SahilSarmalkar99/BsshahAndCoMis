# Word to PDF setup

The backend uses LibreOffice in headless mode so it can convert both legacy `.doc` and modern `.docx` files.

## Windows development machine

1. Install LibreOffice (including Writer) from https://www.libreoffice.org/download/download/.
2. Restart the terminal/IDE and the MIS backend after installation.
3. If LibreOffice is not on PATH, set `LIBREOFFICE_PATH` in the backend `.env` file to the executable, for example:

   `LIBREOFFICE_PATH=C:\\Program Files\\LibreOffice\\program\\soffice.exe`

4. Restart the backend. The route checks this configured path and common Windows installation paths.

## Render / Debian-based Linux hosting

Install LibreOffice Writer in the service build command before starting Node:

`apt-get update && apt-get install -y libreoffice-writer`

The executable should then be available as `libreoffice`. If it is installed elsewhere, set `LIBREOFFICE_PATH` to its full path.

## Production deployment fix (LibreOffice executable missing)

The Word converter runs on the backend host. Installing LibreOffice on a developer's
PC does not install it on Render or another hosted backend. The backend Dockerfile
now installs both `libreoffice-writer` and `libreoffice-calc` and exposes the binary
at `/usr/bin/soffice`.

For the hosted backend:
1. Configure the service to deploy from the `backend/` directory using **Docker**
   (Dockerfile path: `backend/Dockerfile` from the repository root, or `./Dockerfile`
   when the service root is `backend`).
2. Set `LIBREOFFICE_PATH=/usr/bin/soffice` in the service environment.
3. Trigger a clean rebuild/redeploy. A normal Node/native build does not execute this
   Dockerfile and will continue to report that LibreOffice is missing.
4. Check startup/build logs for the `soffice --version` verification in the Docker build.

The frontend keeps processing remaining files when an individual Word conversion fails.
DOC/DOCX are sent one at a time to the authenticated backend endpoint; successful PDFs
download individually and failed files are listed with their server error. Excel's
existing single-workbook preview, column/row selection, timesheet layout and PDF
settings remain in place. The separate bulk Excel control creates a PDF per workbook
using the browser-side PDF engine, so it does not depend on LibreOffice.
