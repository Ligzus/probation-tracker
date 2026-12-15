import { writeFileSync } from "node:fs";
const google =
  "auth != null && auth.token.firebase.sign_in_provider == 'google.com' && auth.token.email_verified == true && auth.token.email != null";
const provider =
  "auth != null && auth.token.firebase.sign_in_provider == 'password'";
const match = (r) => {
  const grant = "root.child('access').child($w).child('" + r + "')";
  return (
    "((" +
    google +
    " && " +
    grant +
    ".val() == auth.token.email) || (" +
    provider +
    " && " +
    grant +
    ".child('uid').val() == auth.uid))"
  );
};
const member = "(" + match("manager") + " || " + match("employee") + ")";
const manager = match("manager");
const child = (k) => "newData.child('" + k + "').val()";
const same = (k) => child(k) + " == data.child('" + k + "').val()";
const str = (max = 12000, min = 0) =>
  "newData.isString() && newData.val().length >= " +
  min +
  " && newData.val().length <= " +
  max;
const bool = "newData.isBoolean()",
  num = "newData.isNumber()";
const date =
  "newData.isString() && newData.val().matches(/^\\d{4}-(0[1-9]|1[012])-(0[1-9]|[12]\\d|3[01])$/)";
const meta = {
  rev: num,
  by: "newData.val() == auth.uid",
  at: "newData.val() == now",
  created: num,
  author: str(128, 1),
};
const initial =
  "(!data.exists() && newData.child('rev').val() == 1 && newData.child('created').val() == now && newData.child('author').val() == auth.uid)";
const next =
  "(data.exists() && " +
  same("created") +
  " && " +
  same("author") +
  " && newData.child('rev').val() == data.child('rev').val()+1)";
function entity(fields, condition = "true", createOnly = false) {
  const schema = { ...meta, ...fields };
  return {
    ".write":
      member +
      " && root.child('workspaces').child($w).child('plans').child($p).child('period').exists() && newData.exists() && (" +
      condition +
      ")",
    ".validate":
      "newData.child('at').val() == now && newData.child('by').val() == auth.uid && newData.hasChildren(" +
      JSON.stringify(Object.keys(schema)) +
      ") && (" +
      initial +
      (createOnly ? "" : " || " + next) +
      ")",
    ...Object.fromEntries(
      Object.entries(schema).map(([k, v]) => [k, { ".validate": v }]),
    ),
    $other: { ".validate": false },
  };
}
const core = {
  title: str(240, 1),
  description: str(),
  info: str(),
  result: str(),
  criteria: str(),
  due: "newData.val() == '' || (" + date + ")",
  archived: bool,
  weight: num + " && newData.val() > 0 && newData.val() <= 100",
  status: "newData.val().matches(/^(todo|doing|review|changes|done)$/)",
};
const employeeCreate =
  "!data.exists() && " +
  ["criteria", "due"].map((k) => child(k) + " == ''").join(" && ") +
  " && " +
  child("archived") +
  " == false && " +
  child("weight") +
  " == 1 && " +
  child("status") +
  " == 'todo'";
const employeeEdit =
  "data.exists() && data.child('status').val() != 'done' && data.child('archived').val() == false && " +
  ["criteria", "due", "archived", "weight"].map(same).join(" && ") +
  " && (" +
  same("status") +
  " || " +
  child("status") +
  ".matches(/^(todo|doing|review)$/))";
const task =
  "root.child('workspaces').child($w).child('plans').child($p).child('tasks').child($t)";
const active = task + ".child('archived').val() == false";
const editable =
  active +
  " && (" +
  manager +
  " || " +
  task +
  ".child('status').val() != 'done') && data.child('deleted').val() != true";
const role =
  "(" +
  manager +
  " && newData.val() == 'manager') || (" +
  match("employee") +
  " && newData.val() == 'employee')";
const comment = entity(
  { text: str(6000, 1), role, reply: str(128) },
  active +
    " && (!data.exists() || (data.child('author').val() == auth.uid && " +
    same("reply") +
    " && " +
    same("role") +
    "))",
);
const nameRule = str(100, 1) + " && newData.val().matches(/.*[^ ].*/)";
const plan = {
  names: {
    ...entity({ employee: nameRule, manager: nameRule }, manager),
    position: { ".validate": "newData.val() == '' || (" + nameRule + ")" },
  },
  period: entity(
    { start: date, end: date },
    manager + " && " + child("start") + " < " + child("end"),
  ),
  tasks: {
    $t: entity(
      core,
      manager + " || (" + employeeCreate + ") || (" + employeeEdit + ")",
    ),
  },
  details: {
    $t: {
      checks: {
        $id: entity(
          { text: str(1500, 1), done: bool, position: num, deleted: bool },
          editable,
        ),
      },
      links: {
        $id: entity(
          {
            title: str(200, 1),
            url:
              "newData.val() == '' || (newData.val().matches(/^https?:\\/\\/.+/) && " +
              str(3000) +
              ")",
            deleted: bool,
          },
          editable,
        ),
      },
      comments: { $id: comment },
    },
  },
  final: {
    $id: entity(
      { text: str(6000, 1), role, reply: str(128) },
      manager +
        " && (!data.exists() || data.child('author').val() == auth.uid)",
    ),
  },
  activity: {
    $id: entity({ role, task: str(128), message: str(500, 1) }, "true", true),
  },
};
const rules = {
  ".read": false,
  ".write": false,
  access: {
    $w: Object.fromEntries(
      ["employee", "manager"].map((r) => [r, { ".read": match(r) }]),
    ),
  },
  workspaces: { $w: { ".read": member, plans: { $p: plan } } },
};
writeFileSync("database.rules.json", JSON.stringify({ rules }, null, 2) + "\n");
