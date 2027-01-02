# Project direction

What the owner has decided about the future of the game, as of 29 December 2026. The reasons and measurements behind it are in the [technical assessment](technical-assessment.md). That report recommends. This page decides.

Three kinds of statements are kept apart here:

- **Agreed:** follow it. Only the owner changes it.
- **Approved trial:** may be tried in a branch of its own once the owner commissions it. A trial decides nothing.
- **Idea for later:** not to be built now. Just don't make it needlessly impossible.

## Agreed

### Technology

1. JavaScript, three.js and WebGL 2 stay for the foreseeable future.
2. The game's own rules and architecture stay where they serve their purpose.
3. One shared codebase for the browser and any later desktop version.
4. The browser version is supported throughout, and stays after a desktop release where that is practical.
5. No move to another engine, and no full move to WebGPU, at this stage.
6. The developers' model viewer and the visual design and quality process stay.
7. The architecture stays open for better rendering, dedicated servers, larger matches and first person. That is a reason to avoid dead ends, not to build ahead.

### Release

8. A commercial release on Steam is a real long-term goal. It isn't near: the game is to be largely complete, polished, thoroughly tested and optimised first.

### Multiplayer and hosting

9. For now multiplayer is for friends and private groups.
10. Nothing paid is bought, subscribed to or deployed at this stage. Reasonable monthly costs are possible later. Before that, the owner gets an assessment of the options: monthly cost in Australian dollars, how far each one scales, upkeep, and when it becomes necessary.

### Speed and quality

11. The development computer is far stronger than what many players have. Don't optimise for it alone. Graphics settings should scale: a reasonable range of gaming computers runs well, and strong ones look clearly better.
12. Judge changes by all of these where they matter, not by average frames alone:
    - average frames a second, slowest 1% and 0.1%, evenness of frame times
    - processor and graphics card time, draw calls, geometry, texture and card memory
    - first loading, building of graphics programs, download size
    - network traffic and the cost of the rules
    - long sessions, and the most demanding fights
13. No permanent limits are set without representative measurements. Weaker computers haven't been measured yet.
    - **Standing goal (30 December 2026):** the most demanding fights the game supports keep at least 60 frames a second on the owner's main computer, at its native 3440 x 1440 and High, with clear headroom for what comes later. It doesn't count as reached because the average and the slowest 1% are above 60: single frames over 16.7 ms that keep coming back are open faults until they are solved. It is not to be reached by lowering High, the resolution, or how much happens in a fight.

### Crew people

14. The new detailed crew member is approved as the foundation and quality standard for people in supporting roles (29 December 2026). Its clothes for all jobs, and the different faces, builds, ages and hair, are approved too (30 December 2026). That closes the development of characters for now. They take the place of the crews before them; the owner approved preparing that on 31 December 2026 and the release on 1 January 2027.
15. Before it spreads to other vessels, it gets budgets for speed and files, based on measurements.

### How work is done

16. The items of the assessment's roadmap aren't started by themselves. The owner commissions each one.

## Approved trials

| Trial | State |
| --- | --- |
| Desktop version with Electron, to learn about compatibility | Approved. In a branch of its own, commissioned separately |
| The new submarine, inside and outside, in first person | Commissioned on 31 December 2026, extended on 2 January 2027 (`docs/submarine-requirements.md`). On its own branch. It replaces the public submarine only after the owner has tried and approved the finished version |

## Ideas for later

- Public matches, private rooms, larger matches, dedicated servers.
- First person: controlling single crew members, walking through submarines, working at physical stations, several players in one submarine, using equipment and weapons, boarding ships, missions.
- Better rendering, such as a picture pipeline, and WebGPU as a measured trial.

## Keeping this page true

When the owner decides something that lasts, change it here in the same pull request or a small one of its own, with the date. Details of a single feature don't belong here.

| Date | Change |
| --- | --- |
| 29 December 2026 | First version |
| 30 December 2026 | The look of the detailed crews is approved, all jobs and all people. Their release is still open |
| 31 December 2026 | Final technical pass on the crews done: memory inside its budget, times measured again |
| 31 December 2026 | The owner approves preparing the crews for release, and 444,000 and 199,000 triangles for their two shared files. Total of all files stays at 48 MB, graphics memory at 1,600 MB. The final word for the release is still to come |
| 31 December 2026 | The crews work with the revised carrier deck and are ready for the owner's final word |
| 1 January 2027 | The owner approves the look, download, triangles and rendering costs of the crews, and publishing them if the comparison with the faster main is acceptable. It is (`docs/character-diversity.md`), and they are released, with names on their overalls |
| 2 January 2027 | The owner has walked through the new submarine and orders damage and flooding, crew movement, outside and weapons, inside, going out onto the hull, and the command room to be built (`docs/submarine-requirements.md`). Hull is never restored at sea. Menu and HUD redesign stay untouched |
| 2 January 2027 | The files of the unpublished submarine are counted by themselves (`unpublished` in `tools/perf/budgets.json`); the sum with the game, the real first load and the memory are still reported each time, because it has to fit before its release. After the second walk the faults named by the owner come before port and dry dock (`docs/submarine-requirements.md`, section 9). An inflatable boat and boarding friends are wanted later |
