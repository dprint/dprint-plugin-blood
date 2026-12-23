Code formatter plugin for the [Blood](https://github.com/anomalyco/blood) programming language.

Formats `.blood` source and manifest files.

## Install and setup

In your project's directory with a dprint.json file, run:

```shellsession
dprint add blood
```

This will update your config file to have an entry for the plugin. Then optionally specify a `"blood"` property to add configuration:

```jsonc
{
  "blood": {
    // blood's config goes here
  },
  "plugins": [
    "npm:@dprint/blood@x.x.x"
  ]
}
```
