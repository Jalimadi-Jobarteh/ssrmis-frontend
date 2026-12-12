import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const BACKEND_DIR = path.resolve(here, "../../../backend");
export const WORK_DIR = path.join(os.tmpdir(), "ssrmis-e2e");
export const SERVER_LOG = path.join(WORK_DIR, "server.log");
export const STORAGE_DIR = path.join(WORK_DIR, "private-files");
export const PORT = 5099;
export const DATABASE_URL = process.env.E2E_DATABASE_URL ?? "postgresql://ssrmis:ssrmis_dev_pw@localhost:5432/ssrmis_test";
