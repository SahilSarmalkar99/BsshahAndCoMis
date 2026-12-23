const express = require("express");
const multer = require("multer");
const fs = require("fs/promises");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");
const {authenticate} = require("../middleware/auth");

const router = express.Router();
const run = promisify(execFile);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (![".doc", ".docx"].includes(ext)) {
      return cb(new Error("Only Microsoft Word .doc and .docx files are supported."));
    }
    cb(null, true);
  }
});

router.post("/word-to-pdf", authenticate, upload.single("document"), async (req, res, next) => {
  let workDir;
  try {
    if (!req.file) return res.status(400).json({ success: false, message: "Choose a Word document first." });

    const originalName = path.basename(req.file.originalname, path.extname(req.file.originalname))
      .replace(/[\\/:*?"<>|]+/g, "-").trim().slice(0, 100) || "document";
    const ext = path.extname(req.file.originalname).toLowerCase();
    workDir = await fs.mkdtemp(path.join(os.tmpdir(), "mis-word-pdf-"));
    const inputPath = path.join(workDir, `${originalName}${ext}`);
    await fs.writeFile(inputPath, req.file.buffer);

    const binary = process.env.LIBREOFFICE_PATH || "soffice";
    try {
      await run(binary, [
        "--headless", `-env:UserInstallation=${path.join(workDir, "lo-profile")}`, "--convert-to", "pdf", "--outdir", workDir, inputPath
      ], { timeout: 120000, maxBuffer: 4 * 1024 * 1024 });
    } catch (error) {
      if (error.code === "ENOENT") {
        return res.status(503).json({
          success: false,
          message: "The Word-to-PDF conversion engine is not installed on this server. Install LibreOffice Writer or set LIBREOFFICE_PATH to the soffice executable."
        });
      }
      throw error;
    }

    const outputPath = path.join(workDir, `${originalName}.pdf`);
    const pdf = await fs.readFile(outputPath);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${originalName}.pdf"`);
    res.setHeader("Content-Length", pdf.length);
    return res.send(pdf);
  } catch (error) {
    if (error.code === "ENOENT" && workDir) {
      return res.status(422).json({ success: false, message: "The uploaded Word file could not be converted. Please check that it is a valid .doc or .docx document." });
    }
    next(error);
  } finally {
    if (workDir) await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
});

router.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    return res.status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({
      success: false,
      message: error.code === "LIMIT_FILE_SIZE" ? "File size must be 25 MB or less." : error.message
    });
  }
  if (error.message?.includes("Only Microsoft Word")) {
    return res.status(415).json({ success: false, message: error.message });
  }
  next(error);
});

module.exports = router;
