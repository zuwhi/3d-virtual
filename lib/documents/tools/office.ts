import "server-only";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { DocumentError } from "../errors";

// Office → PDF needs a real office suite; there is no dependable pure-JS
// renderer. Two backends are supported and detected at run time:
//
//   1. LibreOffice (any OS) — preferred.
//   2. Microsoft Office via COM automation (Windows only) — used when
//      LibreOffice is not installed but Word/Excel/PowerPoint are. Fine for
//      local use; Microsoft does not support it for unattended servers.

export type OfficeApp = "word" | "excel" | "powerpoint";

const CONVERSION_TIMEOUT_MS = 120_000;

const MISSING_DEPENDENCY_MESSAGE =
  "Converting Office files to PDF needs LibreOffice installed on the server (or Microsoft Office on Windows). It was not found.";

function run(file: string, args: string[], cwd: string) {
  return new Promise<{ code: number | null; stderr: string; missing: boolean }>((resolve) => {
    execFile(
      file,
      args,
      { cwd, timeout: CONVERSION_TIMEOUT_MS, windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
      (error, _stdout, stderr) => {
        const failure = error as (NodeJS.ErrnoException & { code?: number | string }) | null;
        resolve({
          code: failure ? (typeof failure.code === "number" ? failure.code : -1) : 0,
          stderr: `${stderr}${failure ? ` ${failure.message}` : ""}`,
          missing: failure?.code === "ENOENT",
        });
      },
    );
  });
}

// ---------- LibreOffice ----------

function libreOfficeCandidates(): string[] {
  const candidates = [process.env.LIBREOFFICE_PATH ?? ""];
  if (process.platform === "win32") {
    for (const base of [process.env.ProgramFiles, process.env["ProgramFiles(x86)"]]) {
      if (base) candidates.push(path.join(base, "LibreOffice", "program", "soffice.exe"));
    }
  } else if (process.platform === "darwin") {
    candidates.push("/Applications/LibreOffice.app/Contents/MacOS/soffice");
  } else {
    candidates.push("/usr/bin/soffice", "/usr/local/bin/soffice", "/opt/libreoffice/program/soffice", "/snap/bin/libreoffice");
  }
  return candidates.filter((candidate) => candidate && existsSync(/* turbopackIgnore: true */ candidate));
}

async function convertWithLibreOffice(inputPath: string, workDir: string): Promise<string | "missing"> {
  // Absolute installs first, then whatever `soffice` resolves to on PATH.
  const executable = libreOfficeCandidates()[0] ?? "soffice";
  const result = await run(
    executable,
    [
      // A private profile per job avoids clashes with a running LibreOffice.
      `-env:UserInstallation=${pathToFileURL(path.join(workDir, "lo-profile")).href}`,
      "--headless",
      "--norestore",
      "--convert-to",
      "pdf",
      "--outdir",
      workDir,
      inputPath,
    ],
    workDir,
  );
  if (result.missing) return "missing";

  const outputPath = path.join(workDir, `${path.parse(inputPath).name}.pdf`);
  if (result.code !== 0 || !existsSync(/* turbopackIgnore: true */ outputPath)) {
    throw new DocumentError("conversion_failed", "The file could not be converted to PDF. It may be damaged.", result.stderr);
  }
  return outputPath;
}

// ---------- Microsoft Office (Windows) ----------

// Opens the file read-only with macros disabled, exports a PDF, and only
// quits the application if it has nothing else open (PowerPoint, for one,
// shares a single instance with the user's own session).
// Exit codes: 0 ok, 1 conversion failed, 3 application not installed.
const OFFICE_SCRIPT = String.raw`param([string]$Kind, [string]$In, [string]$Out)
$ErrorActionPreference = 'Stop'
$app = $null
$status = 0
try {
  if ($Kind -eq 'word') {
    try { $app = New-Object -ComObject Word.Application } catch { exit 3 }
    $app.Visible = $false
    $app.DisplayAlerts = 0
    $app.AutomationSecurity = 3
    $doc = $app.Documents.Open($In, $false, $true)
    $doc.ExportAsFixedFormat($Out, 17)
    $doc.Close($false)
    if ($app.Documents.Count -eq 0) { $app.Quit() }
  } elseif ($Kind -eq 'excel') {
    try { $app = New-Object -ComObject Excel.Application } catch { exit 3 }
    $app.Visible = $false
    $app.DisplayAlerts = $false
    $app.AutomationSecurity = 3
    $book = $app.Workbooks.Open($In, 0, $true)
    $book.ExportAsFixedFormat(0, $Out)
    $book.Close($false)
    if ($app.Workbooks.Count -eq 0) { $app.Quit() }
  } elseif ($Kind -eq 'powerpoint') {
    try { $app = New-Object -ComObject PowerPoint.Application } catch { exit 3 }
    $app.AutomationSecurity = 3
    $deck = $app.Presentations.Open($In, -1, 0, 0)
    $deck.SaveAs($Out, 32)
    $deck.Close()
    if ($app.Presentations.Count -eq 0) { $app.Quit() }
  } else {
    $status = 1
  }
} catch {
  [Console]::Error.WriteLine($_.Exception.Message)
  $status = 1
  if ($app) { try { $app.Quit() } catch {} }
} finally {
  if ($app) { [void][Runtime.InteropServices.Marshal]::ReleaseComObject($app) }
}
exit $status
`;

async function convertWithMicrosoftOffice(
  app: OfficeApp,
  inputPath: string,
  workDir: string,
): Promise<string | "missing"> {
  if (process.platform !== "win32") return "missing";

  const scriptPath = path.join(workDir, "convert.ps1");
  const outputPath = path.join(workDir, "output.pdf");
  await writeFile(scriptPath, OFFICE_SCRIPT, "utf8");

  // Paths are passed as arguments to a fixed script, never spliced into it.
  const result = await run(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", scriptPath, "-Kind", app, "-In", inputPath, "-Out", outputPath],
    workDir,
  );
  if (result.missing || result.code === 3) return "missing";
  if (result.code !== 0 || !existsSync(/* turbopackIgnore: true */ outputPath)) {
    throw new DocumentError("conversion_failed", "The file could not be converted to PDF. It may be damaged.", result.stderr);
  }
  return outputPath;
}

// `inputPath` must be inside `workDir` and carry the right file extension.
export async function convertOfficeToPdf(app: OfficeApp, inputPath: string, workDir: string): Promise<Buffer> {
  let outputPath = await convertWithLibreOffice(inputPath, workDir);
  if (outputPath === "missing") outputPath = await convertWithMicrosoftOffice(app, inputPath, workDir);
  if (outputPath === "missing") {
    throw new DocumentError("missing_dependency", MISSING_DEPENDENCY_MESSAGE);
  }
  return readFile(outputPath);
}
