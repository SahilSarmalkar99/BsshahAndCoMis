const express = require("express");
const multer = require("multer");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");
const { authenticate } = require("../../middleware/auth");

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

function findLibreOffice() {
  const candidates = [
    process.env.LIBREOFFICE_PATH,
    "/usr/bin/soffice",
    "/usr/bin/libreoffice",
    "/usr/local/bin/soffice",
    "C:\\Program Files\\LibreOffice\\program\\soffice.exe",
    "C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe",
    process.platform === "win32" ? "soffice.exe" : "soffice",
  ].filter(Boolean);
  return candidates.find(candidate => !path.isAbsolute(candidate) || fs.existsSync(candidate));
}

router.post("/word-to-pdf", authenticate, upload.any(), async (req, res) => {
  // Accept the conventional "file" field and common legacy form field names.
  // This prevents a harmless frontend field-name mismatch from appearing as
  // "Select a Word document first".
  const uploaded = req.files?.find(item =>
    ["file", "document", "wordFile", "wordDocument"].includes(item.fieldname)
  ) || req.files?.[0] || req.file;

  if (!uploaded) {
    return res.status(400).json({
      success: false,
      message: "No Word file reached the server. Please choose the file again and retry. If this continues, check that the request uses multipart/form-data.",
    });
  }
  req.file = uploaded;
  const ext = path.extname(req.file.originalname || "").toLowerCase();
  if (![".doc", ".docx", ".docm", ".rtf"].includes(ext)) {
    return res.status(400).json({ success: false, message: "Supported formats: .doc, .docx, .docm and .rtf." });
  }

  const office = findLibreOffice();
  if (!office) {
    return res.status(503).json({
      success: false,
      message: "Word-to-PDF engine unavailable: LibreOffice is not installed in this running backend. Redeploy the backend with the included Dockerfile and confirm LIBREOFFICE_PATH=/usr/bin/soffice.", code: "WORD_ENGINE_MISSING",
    });
  }

  const tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "mis-word-pdf-"));
  const inputPath = path.join(tempDir, `source${ext}`);
  const outputDir = path.join(tempDir, "out");
  try {
    await fs.promises.mkdir(outputDir);
    await fs.promises.writeFile(inputPath, req.file.buffer);
    const profile = `file://${path.join(tempDir, "lo-profile").replace(/\\/g, "/")}`;
    await new Promise((resolve, reject) => {
      const child = spawn(office, [
        "--headless",
        "--nologo",
        "--nodefault",
        "--nofirststartwizard",
        `-env:UserInstallation=${profile}`,
        "--convert-to",
        "pdf:writer_pdf_Export",
        "--outdir",
        outputDir,
        inputPath,
      ], { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });

      let stderr = "";
      child.stderr.on("data", chunk => { stderr += chunk.toString().slice(0, 4000); });
      child.once("error", error => reject(error));
      child.once("close", code => {
        if (code === 0) resolve();
        else reject(new Error(`LibreOffice conversion failed (exit ${code}). ${stderr.slice(0, 1200)}`));
      });
      const timer = setTimeout(() => {
        child.kill("SIGKILL");
        reject(new Error("Word conversion timed out. Please try a smaller document."));
      }, 90000);
      child.once("close", () => clearTimeout(timer));
    });

    const pdfPath = path.join(outputDir, "source.pdf");
    if (!fs.existsSync(pdfPath)) throw new Error("The conversion engine did not create a PDF. The Word file may be damaged or password-protected.");
    const pdf = await fs.promises.readFile(pdfPath);
    const downloadName = path.basename(req.file.originalname, ext).replace(/[\\/:*?"<>|]+/g, "-") + ".pdf";
    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(downloadName)}`,
      "Content-Length": pdf.length,
    });
    return res.send(pdf);
  } catch (error) {
    console.error("Word to PDF conversion:", error);
    return res.status(502).json({
      success: false,
      message: error.code === "ENOENT"
        ? "LibreOffice was not found. Deploy the backend with the supplied Dockerfile to install the free conversion engine."
        : error.message || "Unable to convert this Word document.",
    });
  } finally {
    fs.promises.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
});

module.exports = router;
