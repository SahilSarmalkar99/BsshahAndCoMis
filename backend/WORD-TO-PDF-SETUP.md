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
