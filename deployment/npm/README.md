# @dprint/blood

npm distribution of [dprint-plugin-blood](https://github.com/dprint/dprint-plugin-blood), a code formatter plugin for the [Blood](https://github.com/anomalyco/blood) programming language.

Use this with [@dprint/formatter](https://github.com/dprint/js-formatter) or just use @dprint/formatter and download the [dprint-plugin-blood Wasm file](https://github.com/dprint/dprint-plugin-blood/releases).

## Example

```ts
import { getBuffer } from "@dprint/blood";
import { createFromBuffer } from "@dprint/formatter";

const formatter = createFromBuffer(getBuffer());

console.log(
  formatter.formatText({
    filePath: "file.blood",
    fileText: "pub fn add(a:i64,b:i64)->i64{a+b}",
  }),
);
```
