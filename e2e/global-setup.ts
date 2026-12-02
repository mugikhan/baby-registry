import { runSql } from "./db";

export default function globalSetup() {
  runSql("DELETE FROM rate_limits");
}
