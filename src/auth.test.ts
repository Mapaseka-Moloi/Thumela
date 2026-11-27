import { isAuthorized, parseAdminIds } from "./auth";

let failures = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) {
    failures++;
    console.error(`FAIL ${name}: got ${a}, want ${e}`);
  } else {
    console.log(`ok   ${name}`);
  }
}

check("undefined env -> no admins", parseAdminIds(undefined), []);
check("empty env -> no admins", parseAdminIds(""), []);
check("single id", parseAdminIds("123456789"), [123456789]);
check("multiple ids", parseAdminIds("1, 2,3"), [1, 2, 3]);
check("ignores junk", parseAdminIds("abc, 0, -5, 7"), [7]);
check("rejects decimals", parseAdminIds("12.5"), []);

const admins = parseAdminIds("111,222");
check("authorised admin", isAuthorized(admins, 111), true);
check("other user rejected", isAuthorized(admins, 999), false);
check("missing user rejected", isAuthorized(admins, undefined), false);
check("no admins configured -> nobody authorised", isAuthorized([], 111), false);

if (failures > 0) {
  console.error(`\n${failures} test(s) failed`);
  process.exit(1);
}
console.log("\nAll auth tests passed");
