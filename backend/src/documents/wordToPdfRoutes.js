const express = require("express");
const multer = require("multer");
const os = require("os");
const path = require("path");
const fs = require("fs/promises");
const { execFile } = require("child_process");
const { promisify } = require("util");
const { authenticate } = require("../middleware/auth");

const router = express.Router();
const run = promisify(execFile);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (ext !== ".doc") return cb(new Error("Please upload a legacy Word .doc file."));
    cb(null, true);
  }
});

router.post("/legacy-doc-to-pdf", authenticate, upload.single("file"), async (req, res, next) => {
  let workDir;
  try {
    if (!req.file) return res.status(400).json({ success: false, message: "Please select a .doc file." });
    workDir = await fs.mkdtemp(path.join(os.tmpdir(), "mis-word-pdf-"));
    const inputPath = path.join(workDir, "source.doc");
    await fs.writeFile(inputPath, req.file.buffer);

    // LibreOffice performs native Word document layout conversion on the server.
    await run(process.env.LIBREOFFICE_PATH || "libreoffice", [
      "--headless", "--convert-to", "pdf", "--outdir", workDir, inputPath
    ], { timeout: 120000, maxBuffer: 4 * 1024 * 1024 });

    const outputPath = path.join(workDir, "source.pdf");
    const pdf = await fs.readFile(outputPath);
    const downloadName = `${path.basename(req.file.originalname, path.extname(req.file.originalname))}.pdf`;
    res.set({ "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${downloadName.replace(/[\r\n"\\]/g, "_")}"`, "Content-Length": pdf.length });
    res.send(pdf);
  } catch (error) {
    if (error.code === "ENOENT") {
      return res.status(503).json({ success: false, message: "Legacy .doc conversion is not configured on the server. Install LibreOffice on the backend host and restart the service." });
    }
    if (error.code === "ENOENT" || /source\.pdf/.test(error.message || "")) {
      return res.status(422).json({ success: false, message: "Unable to convert this .doc file. It may be damaged or password-protected." });
    }
    next(error);
  } finally {
    if (workDir) await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
});

module.exports = router;
