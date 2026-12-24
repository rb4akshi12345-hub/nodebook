# Nodebook

A visual library for DaVinci Resolve and Fusion. Every expression, node and preset plays live in the browser, and you can open any of them to change it, see how it is wired, and copy it into Resolve.

- **49 expressions**: loops, wiggles, bounces, counters, links between nodes and more, written for Fusion
- **50 nodes**: what each one does, shown moving
- **31 presets**: titles, logos, buttons, charts, backgrounds and footage effects, with their full node structure
- **Your own presets**: paste nodes from Resolve, or build a graph on the page, and save it

## Run it

There is nothing to install or build. The page uses JavaScript modules, so it needs a small web server:

```bash
python3 -m http.server 5331
```

Then open <http://localhost:5331>.

## Put it online with GitHub Pages

In the repository on GitHub, open **Settings**, then **Pages**. Under **Branch**, choose `main` and `/ (root)`, and save.

## Use it with Resolve

**Expressions:** right-click a control in the Fusion inspector, choose Expression, and paste.

**Nodes:** press *Copy nodes for Fusion*, click an empty part of the Fusion node editor, and paste. Drag each clip onto its `Plug in` node, then connect the last node to MediaOut.

Fusion counts `time` in frames, not seconds. The expressions here assume 24 frames per second, so change 24 if your timeline runs at another rate.

## How it works

| File | What it holds |
| --- | --- |
| `expressions.js`, `nodes.js`, `presets.js` | The library itself, as data |
| `doc.js` | The node graph, and reading and writing Fusion's text format |
| `lua.js` | A small interpreter for the Lua that Fusion expressions use |
| `gl.js` | Draws a graph with WebGL 2, node by node |
| `sketch.js` | Illustrations for tools a browser cannot run, such as 3D and tracking |
| `store.js` | Saved presets |
| `app.js` | The pages |

Checked against DaVinci Resolve Studio 21.1: 48 of the 49 expressions gave the same values (the other is random), and every preset pasted and rendered. Soft effects such as blur, glow and noise look close to Resolve, not identical.

On GitHub Pages, saved presets stay in the browser they were made in. Use *Copy all my presets* to move them.

## Credits

Photographs from [Unsplash](https://unsplash.com), under the Unsplash License: [Thomas Lefebvre](https://unsplash.com/photos/aRXPJnXQ9lU), [Dietmar Becker](https://unsplash.com/photos/8Zt0xOOK4nI), [Victor Erixon](https://unsplash.com/photos/_poRbNNfcE8), [Orlova Maria](https://unsplash.com/photos/DYW1s0AfLwo), [hieu le](https://unsplash.com/photos/SrkuyPb3aUk), [Alexander Dimitrov](https://unsplash.com/photos/KGy1GFeKBu4) (cut out and placed on green), [Jens Lelie](https://unsplash.com/photos/GUneOBRhq9w), [Brian Gonzalez](https://unsplash.com/photos/llYg8Ni43fc), [Mr. Marco](https://unsplash.com/photos/QP1dUyQ8WsI), [Alejandro Escamilla](https://unsplash.com/photos/yC-Yzbqy7PY), [Margaret Barley](https://unsplash.com/photos/Qo51KwK1dKg) and [Josh Felise](https://unsplash.com/photos/11Q8ApbwkVI).

An independent study tool, not made or endorsed by Blackmagic Design. DaVinci Resolve and Fusion are their trademarks.
