# Word to PDF conversion deployment

The `/api/documents/word-to-pdf` endpoint uses LibreOffice Writer in headless mode.
This is intentional: it renders Word documents as documents, preserving page layout,
letterheads, images, tables, paragraph styles, page breaks, headers and footers.

## Docker deployment

Build the backend with `backend/Dockerfile`. It installs LibreOffice Writer and the
basic font packages required for conversion. The service listens on port 5000.

If deploying without the Dockerfile, install LibreOffice Writer on the host and set
`LIBREOFFICE_PATH` to the `soffice` executable. Without the conversion engine the
endpoint returns HTTP 503 with a setup message; it does not silently generate a
plain-text PDF with broken formatting.

Supported input: `.doc` and `.docx`, up to 25 MB.
