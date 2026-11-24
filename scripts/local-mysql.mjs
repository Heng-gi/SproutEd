import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile, access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";

const root = fileURLToPath(new URL("../", import.meta.url));
const home = path.join(root, ".local");
const data = path.join(home, "mysql-data");
const socketPath = path.join(home, "mysql.sock");
const configPath = path.join(home, "mysql-local.json");
const binary = process.env.MYSQLD || "/usr/local/mysql/bin/mysqld";
const exists = async (file) =>
  access(file).then(
    () => true,
    () => false,
  );
const secret = () => randomBytes(24).toString("hex");
await mkdir(home, { recursive: true, mode: 0o700 });
if (!(await exists(configPath))) {
  if (await exists(data)) throw new Error("已有 MySQL 数据目录，缺少连接配置。请先恢复 .local/mysql-local.json。");
  await writeFile(configPath, JSON.stringify({ admin: secret(), password: secret() }), {
    mode: 0o600,
    flag: "wx",
  });
}
const config = JSON.parse(await readFile(configPath, "utf8"));
const admin = (password) => mysql.createConnection({ socketPath, user: "root", password, connectTimeout: 2500 });
if (!(await exists(path.join(data, "mysql")))) {
  await mkdir(data, { recursive: true, mode: 0o700 });
  execFileSync(
    binary,
    [
      "--no-defaults",
      "--initialize-insecure",
      "--datadir=" + data,
      "--log-error=" + path.join(home, "mysql-init.log"),
    ],
    { stdio: "inherit" },
  );
}
let connection;
try {
  connection = await admin(config.admin);
} catch (err) {
  if (["ENOENT", "ECONNREFUSED"].includes(err.code)) {
    execFileSync(
      binary,
      [
        "--no-defaults",
        "--datadir=" + data,
        "--socket=" + socketPath,
        "--skip-networking",
        "--mysqlx=OFF",
        "--daemonize",
        "--pid-file=" + path.join(home, "mysql.pid"),
        "--log-error=" + path.join(home, "mysql.log"),
        "--skip-log-bin",
        "--innodb-buffer-pool-size=64M",
        "--innodb-redo-log-capacity=32M",
      ],
      { stdio: "inherit" },
    );
  } else if (err.code !== "ER_ACCESS_DENIED_ERROR") throw err;
  try {
    connection = await admin(config.admin);
  } catch (err) {
    if (err.code !== "ER_ACCESS_DENIED_ERROR") throw err;
    connection = await admin("");
    await connection.query("ALTER USER 'root'@'localhost' IDENTIFIED BY ?", [config.admin]);
  }
}
try {
  await connection.query(
    "CREATE DATABASE IF NOT EXISTS ailearner CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci",
  );
  await connection.query("CREATE USER IF NOT EXISTS 'ailearner'@'localhost' IDENTIFIED BY ?", [config.password]);
  await connection.query("GRANT ALL ON ailearner.* TO 'ailearner'@'localhost'");
  console.log("项目 MySQL 已就绪，仅使用本机项目目录内的套接字。");
} finally {
  await connection.end();
}
