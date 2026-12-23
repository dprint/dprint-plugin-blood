// @ts-check
const assert = require("assert");
const createFromBuffer = require("@dprint/formatter").createFromBuffer;
const getBuffer = require("./index").getBuffer;

const formatter = createFromBuffer(getBuffer());
const result = formatter.formatText({
  filePath: "file.blood",
  fileText: "namespace   demo;\npub fn add(a:i64,b:i64)->i64{\na+b\n}\n",
});

assert.strictEqual(
  result,
  "namespace demo\n\npub fn add(a: i64, b: i64) -> i64 {\n    a + b\n}\n",
);
