
const express = require("express");
const multer = require("multer");
const fs = require("fs/promises");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");
const { pathToFileURL } = require("url");

const { authenticate } = require("../middleware/auth");

const router = express.Router();
const run = promisify(execFile);

// --------------------------------------------------
// Multer Configuration
// --------------------------------------------------

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: 25 * 1024 * 1024,
    files: 1
  },

  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();

    if (![".doc", ".docx"].includes(ext)) {
      return cb(
        new Error(
          "Only Microsoft Word .doc and .docx files are supported."
        )
      );
    }

    cb(null, true);
  }
});

// --------------------------------------------------
// Word to PDF Conversion
// --------------------------------------------------

router.post(
  "/word-to-pdf",
  authenticate,
  upload.single("document"),
  async (req, res, next) => {
    let workDir;

    try {
      // Validate uploaded file
      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: "Choose a Word document first."
        });
      }

      // Sanitize original filename
      const originalName = path
        .basename(
          req.file.originalname,
          path.extname(req.file.originalname)
        )
        .replace(/[\\/:*?"<>|]+/g, "-")
        .trim()
        .slice(0, 100) || "document";

      const ext = path
        .extname(req.file.originalname)
        .toLowerCase();

      // Create temporary working directory
      workDir = await fs.mkdtemp(
        path.join(os.tmpdir(), "mis-word-pdf-")
      );

      const inputPath = path.join(
        workDir,
        `${originalName}${ext}`
      );

      // Save uploaded Word document
      await fs.writeFile(inputPath, req.file.buffer);

      // LibreOffice executable
      const binary =
        process.env.LIBREOFFICE_PATH || "/usr/bin/soffice";

      // Create isolated LibreOffice profile and home directory
      const profileDir = path.join(workDir, "lo-profile");
      const homeDir = path.join(workDir, "home");

      await fs.mkdir(profileDir, { recursive: true });
      await fs.mkdir(homeDir, { recursive: true });

      const profileUrl = pathToFileURL(profileDir).href;

      console.log("Starting Word to PDF conversion...");
      console.log("Input file:", inputPath);
      console.log("LibreOffice executable:", binary);

      // Run LibreOffice
      try {
        const { stdout, stderr } = await run(
          binary,
          [
            "--headless",
            "--nologo",
            "--nodefault",
            "--nofirststartwizard",
            `-env:UserInstallation=${profileUrl}`,
            "--convert-to",
            "pdf:writer_pdf_Export",
            "--outdir",
            workDir,
            inputPath
          ],
          {
            timeout: 120000,
            maxBuffer: 4 * 1024 * 1024,

            env: {
              ...process.env,
              HOME: homeDir,
              TMPDIR: workDir,
              SAL_USE_VCLPLUGIN: "gen"
            }
          }
        );

        console.log("LibreOffice stdout:", stdout);

        if (stderr) {
          console.warn("LibreOffice stderr:", stderr);
        }
      } catch (error) {
        console.error("LibreOffice conversion failed:", {
          message: error.message,
          code: error.code,
          stdout: error.stdout,
          stderr: error.stderr
        });

        if (error.code === "ENOENT") {
          return res.status(503).json({
            success: false,
            message:
              "LibreOffice is not installed or its executable path is incorrect. Please check the server configuration."
          });
        }

        return res.status(422).json({
          success: false,
          message:
            "LibreOffice could not convert this Word document. Please try another valid .doc or .docx file."
        });
      }

      // Locate generated PDF
      const outputPath = path.join(
        workDir,
        `${originalName}.pdf`
      );

      let pdf;

      try {
        pdf = await fs.readFile(outputPath);
      } catch (error) {
        console.error("Generated PDF not found:", error);

        return res.status(422).json({
          success: false,
          message:
            "PDF generation failed. The conversion engine did not produce an output file."
        });
      }

      // Validate generated PDF
      if (!pdf || pdf.length === 0) {
        return res.status(422).json({
          success: false,
          message: "The generated PDF file is empty."
        });
      }

      // Send PDF to frontend
      res.setHeader("Content-Type", "application/pdf");

      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${originalName}.pdf"`
      );

      res.setHeader("Content-Length", pdf.length);

      console.log("Word to PDF conversion successful.");

      return res.send(pdf);

    } catch (error) {
      console.error("Word to PDF route error:", error);

      return next(error);

    } finally {
      // Remove temporary files
      if (workDir) {
        await fs.rm(workDir, {
          recursive: true,
          force: true
        }).catch((error) => {
          console.error("Temporary directory cleanup failed:", error);
        });
      }
    }
  }
);

// --------------------------------------------------
// Upload and Validation Error Handling
// --------------------------------------------------

router.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    return res.status(
      error.code === "LIMIT_FILE_SIZE" ? 413 : 400
    ).json({
      success: false,
      message:
        error.code === "LIMIT_FILE_SIZE"
          ? "File size must be 25 MB or less."
          : error.message
    });
  }

  if (
    error.message?.includes("Only Microsoft Word")
  ) {
    return res.status(415).json({
      success: false,
      message: error.message
    });
  }

  next(error);
});

module.exports = router;
