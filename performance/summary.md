## Performance: 1 thing to look at. Nothing stands in the way

| | What | Before | Now | Change | Why, and what to do |
|---|---|---|---|---|---|
| ▲ Warning | Separate pieces of a file<br>`asset/carrier.glb/draws` and 1 more | 76 | 76 calls | 0.0% | 76 calls, beyond the target of 40 for a file of the kind &quot;hero ship&quot;. Each piece is a draw call for each copy in view. Merge what never moves by itself. |

- Not compared, because it could not be measured in main: typical (Error: This version of the game cannot play a match that was worked out beforehand)

<details><summary>11 small changes, 1 thing got better</summary>

| | What | Before | Now | Change | Why, and what to do |
|---|---|---|---|---|---|
| ● Note | Size of a file<br>`asset/jet.glb/bytes` | 6.11 | 6.11 MB | 0.0% | 6.11 MB, beyond the target of 5 for a file of the kind &quot;aircraft&quot;. allowed up to 6.5 until 2027-06-30: The approved fighter jet has seven pictures of its own, three of them for parts that are only seen close up. The owner approved its look before there were budgets |
| ● Note | A file on the graphics card<br>`asset/jet.glb/card` | 197 | 197 MB | 0.0% | 197 MB, beyond the target of 110 for a file of the kind &quot;aircraft&quot;. allowed up to 200 until 2027-06-30: The approved fighter jet has seven pictures of its own, three of them for parts that are only seen close up. The owner approved its look before there were budgets. The kind of model decides what is right (classes below). |
| ● Note | Separate pieces of a file<br>`asset/jet.glb/draws` | 49 | 49 calls | 0.0% | 49 calls, beyond the target of 25 for a file of the kind &quot;aircraft&quot;. allowed up to 50 until 2027-06-30: The approved fighter jet has seven pictures of its own, three of them for parts that are only seen close up. The owner approved its look before there were budgets. Each piece is a draw call for each copy in view. Merge what never moves by itself. |
| ● Note | Draw calls in a scene<br>`typical/draws.mean` and 1 more |  | 224 calls |  |  |
| ● Note | Triangles in a scene<br>`typical/triangles.mean` |  | 5,057,032 triangles |  |  |
| ● Note | Things and materials in a scene<br>`typical/meshes` and 1 more |  | 300 meshes |  |  |
| ● Note | Lights<br>`typical/lights` |  | 4 lights |  |  |
| ● Note | New graphics programs in play<br>`typical/programs.new` |  | 0 programs |  |  |
| ● Note | Memory of the graphics card in a scene<br>`typical/memory.card` |  | 1,478 MB |  |  |
| ✔ Better | Triangles in a scene<br>`ships-near/triangles.mean` | 7,756,099 | 7,231,460 triangles | -6.8% |  |

</details>

724 numbers checked. Version 3d2bc15ab595 on AMD EPYC 9V74 80-Core Processor, Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver, 1920 x 1080, high. No graphics card was used, so frame rates are not part of this. How to read this and what to do: tools/perf/README.md.