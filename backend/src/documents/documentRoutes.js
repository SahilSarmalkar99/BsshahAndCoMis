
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
        new Error("Only Microsoft Word .doc and .docx files are supported.")
      );
    }

    cb(null, true);
  }
});

router.post(
  "/word-to-pdf",
  authenticate,
  upload.single("document"),
  async (req, res, next) => {
    let workDir;

    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: "Choose a Word document first."
        });
      }

      const originalName =
        path.basename(
          req.file.originalname,
          path.extname(req.file.originalname)
        )
          .replace(/[\\/:*?"<>|]+/g, "-")
          .trim()
          .slice(0, 100) || "document";

      const ext = path.extname(req.file.originalname).toLowerCase();

      workDir = await fs.mkdtemp(
        path.join(os.tmpdir(), "mis-word-pdf-")
      );

      const inputPath = path.join(
        workDir,
        `${originalName}${ext}`
      );

      const outputDir = path.join(workDir, "output");
      const profileDir = path.join(workDir, "lo-profile");
      const homeDir = path.join(workDir, "home");

      await Promise.all([
        fs.mkdir(outputDir, { recursive: true }),
        fs.mkdir(profileDir, { recursive: true }),
        fs.mkdir(homeDir, { recursive: true })
      ]);

      await fs.writeFile(inputPath, req.file.buffer);

      const binary =
        process.env.LIBREOFFICE_PATH || "/usr/bin/soffice";

      console.log("========== WORD TO PDF ==========");
      console.log("Input:", inputPath);
      console.log("LibreOffice:", binary);

      // Use a headless environment without X11 or Wayland.
      const libreOfficeEnv = { ...process.env };

      delete libreOfficeEnv.DISPLAY;
      delete libreOfficeEnv.WAYLAND_DISPLAY;
      delete libreOfficeEnv.XAUTHORITY;

      libreOfficeEnv.HOME = homeDir;
      libreOfficeEnv.TMPDIR = workDir;
      libreOfficeEnv.SAL_USE_VCLPLUGIN = "svp";

      try {
        const result = await run(
          binary,
          [
            "--headless",
            "--invisible",
            "--nologo",
            "--nodefault",
            "--norestore",
            "--nolockcheck",
            "--nofirststartwizard",
            `-env:UserInstallation=${pathToFileURL(profileDir).href}`,
            "--convert-to",
            "pdf:writer_pdf_Export",
            "--outdir",
            outputDir,
            inputPath
          ],
          {
            timeout: 120000,
            maxBuffer: 4 * 1024 * 1024,
            env: libreOfficeEnv
          }
        );

        console.log("LibreOffice stdout:", result.stdout);
        console.log("LibreOffice stderr:", result.stderr);

      } catch (error) {
        console.error("LibreOffice execution failed:", {
          message: error.message,
          code: error.code,
          stdout: error.stdout,
          stderr: error.stderr
        });

        if (error.code === "ENOENT") {
          return res.status(503).json({
            success: false,
            message: "LibreOffice executable was not found."
          });
        }

        return res.status(422).json({
          success: false,
          message: "LibreOffice failed to convert the Word document.",
          error: error.stderr || error.message
        });
      }

      // Find generated PDF.
      const files = await fs.readdir(outputDir);

      console.log("Generated files:", files);

      const pdfFile = files.find(
        file => path.extname(file).toLowerCase() === ".pdf"
      );

      if (!pdfFile) {
        return res.status(422).json({
          success: false,
          message: "LibreOffice did not generate a PDF. Check server logs."
        });
      }

      const outputPath = path.join(outputDir, pdfFile);
      const pdf = await fs.readFile(outputPath);

      if (!pdf.length) {
        return res.status(422).json({
          success: false,
          message: "Generated PDF is empty."
        });
      }

      console.log("PDF generated successfully:", pdfFile);
      console.log("PDF size:", pdf.length);

      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${originalName}.pdf"`
      );
      res.setHeader("Content-Length", pdf.length);

      return res.send(pdf);

    } catch (error) {
      console.error("Word-to-PDF error:", error);
      return next(error);

    } finally {
      if (workDir) {
        await fs.rm(workDir, {
          recursive: true,
          force: true
        }).catch(console.error);
      }
    }
  }
);

// Upload error handling.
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

  if (error.message?.includes("Only Microsoft Word")) {
    return res.status(415).json({
      success: false,
      message: error.message
    });
  }

  next(error);
});

module.exports = router;
