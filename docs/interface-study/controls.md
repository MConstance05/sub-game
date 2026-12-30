# Controls, today and proposed

Every control of the game, and a proposal with one set of ideas for all vehicles. **No live key has been changed.** This file is made from `design/interface/shared/bindings.js`: change the list and run `node design/interface/shell/build.mjs`.

## What is wrong today

| Fault | Example |
| --- | --- |
| One key, different meanings | E brings you back to the submarine, but in the jet it is the jammer. F is sonar, but in the jet flares, and while watching "follow". H is the towed array, and while watching it hides everything. L aims on the map, and is wanted for lights |
| One action, different keys | Defending yourself is 3 in the submarine, F in the jet and automatic in the helicopter. Stepping to the next target is X, or the arrows while watching |
| The mouse changes its meaning | The wheel zooms the map, except while placing a Deep SLBM, when it sets the depth. The right button takes a target off a plan, but sends a followed torpedo elsewhere |
| Can lose something by accident | A second press of H while the array comes in cuts it loose. Ctrl with W closes the browser tab |
| Hard to find | Shift 2, Shift U, Shift K, Z, holding 7, and Shift with the hatch plan are only in the long list of the pause menu |
| No key | The repair box, and settings outside a match |
| Can't be changed | Nothing can, which also shuts out other keyboards and players who need other keys |

## The ideas behind the proposal

1. **W, S, A, D, Space, C** move, and mean faster, slower, left, right, up, down in everything that moves, on foot too.
2. **1** is the main weapon, **2** the second, **3 defends you**, **4** to **9** are special, in every vehicle. Shift with a weapon is its other way of working, usually "by itself".
3. **F** is a sensor, **Q** the way of moving or shooting, **X** next target, **T** lock this, **V** ride along, **E** step in, step out, back to your boat, **M** map, **L** light, **O** the board of the vehicle.
4. **Esc** always goes one step back, and **right click** always undoes on the map.
5. Familiar keys stay. 24 of 125 existing entries change.
6. Every context has its own list. The same key may be used in two contexts, never twice in one, and never against the keys that work everywhere. The settings screen of direction C shows such conflicts in red.

Checked by script: no conflicts in any context. Keys that the browser takes for itself (Ctrl with W, T or N) are not used.

## Changes that players will notice

| Where | What | Today | Proposed | Why |
| --- | --- | --- | --- | --- |
| Everywhere | Full screen | G | **F11 / G** | F11 is what everyone tries first |
| Everywhere | Hide the interface | H (watching only) | **F10** | One key in every context, for pictures and films |
| Submarine | Anti-missile missiles by themselves | Z | **Shift 6** | Same rule as Shift K: Shift with a weapon makes it automatic |
| Submarine | Boat board: rooms, damage, hatches | O (hatches only) | **O** | The hatch panel becomes one page of the damage board, so that no new key is needed |
| SeaScan and guided torpedo | Steer | Mouse (SeaScan), A, D (torpedo) | **Mouse / A, D** | Both follow the mouse |
| SeaScan and guided torpedo | Up | W / Space / ↑ | **Space** | Up is Space everywhere. W means faster everywhere |
| SeaScan and guided torpedo | Down | S / C / ↓ | **C** |  |
| Helicopter | Flares | by themselves | **3** | New: 3 defends you in every vehicle. The crew still throws them by itself too |
| Helicopter | Ride along with a weapon | V (leaves the helicopter) | **V** | E brings you back into the helicopter, not to the submarine |
| Fighter jet | Flares | F | **3** | F is a sensor everywhere else. 3 defends you in every vehicle |
| Fighter jet | Jammer | E | **4** | E means "back to your submarine" everywhere else. Pressing it by habit now fires the jammer |
| Fighter jet | Back to your submarine | U | **E / U** | E now works here too |
| Watching | Next to follow | → | **X / →** | X is "next target" everywhere |
| Watching | Previous to follow | ← | **Shift X / ←** |  |
| Watching | Follow what you look at | F / Left button | **T / Left button** | T is "lock this" everywhere. F stays as a second key |
| Map and strike plan | Take off, or stop choosing a place | Right button (only in the plan) | **Right button** | Today only the key that began it can stop it |
| Map and strike plan | Send the followed torpedo here | Right button | **Shift Right button** | The right button now always means "undo" on the map |
| Map and strike plan | Move the map | Middle button | **Drag** | Dragging with the left button is what people try first. The middle button goes on working on the map |
| Map and strike plan | How deep a Deep SLBM goes off | Wheel (zoom is Shift Wheel) | **Alt Wheel** | The wheel always zooms |
| Map and strike plan | Aim at the target | L | **T** | T is the target key everywhere, and L becomes the lights |
| Map and strike plan | Close | M / I / Esc | **M / I** | Esc still closes it, as everything |
| Menus | Move | Tab | **Arrow keys / Tab** | Today only Tab moves through a menu |
| Menus | Choose | Enter | **Enter / Space** |  |
| Menus | Back | Esc (only guide and pause menu) | **Esc** | One level back, everywhere |

For one version after the change, the old key still works and says where the new one is. Whoever wants the old set can choose "Keys as before" in the settings.

## Complete tables

### Everywhere

| What it does | Today | Proposed |
| --- | --- | --- |
| Menu, or close what is open | Esc | Esc |
| Full screen | G | **F11 / G** |
| Free the cursor while held | Ctrl | Ctrl |
| Free the cursor, on and off | none | **Middle button** |
| Hide the interface | H (watching only) | **F10** |
| Quick words to the team | none | **/** |
| Mark a place for the team | none | **Z** |
| Teams and score | none | **`** |

### Submarine

| What it does | Today | Proposed |
| --- | --- | --- |
| Speed up a step | W | W |
| Slow down a step | S | S |
| Left | A / ← | A / ← |
| Right | D / → | D / → |
| Rise | Space / ↑ | Space / ↑ |
| Dive | C / ↓ | C / ↓ |
| Emergency surface | Shift Space | Shift Space |
| Emergency dive | Shift C | Shift C |
| Look and aim | Mouse | Mouse |
| Zoom in, or aim a Tomahawk on the surface | Right button | Right button |
| Camera distance | Wheel | Wheel |
| Fire a tube | Left button / 1 | Left button / 1 |
| Next load for the tubes | Tab | Tab |
| Cruise missile | 2 | 2 |
| Hypersonic missile | Shift 2 | Shift 2 |
| Decoy | 3 | 3 |
| SeaScan: launch, or go to it | 4 | 4 |
| Sonar mine | 5 | 5 |
| Anti-missile missile | 6 | 6 |
| Anti-missile missiles by themselves | Z | **Shift 6** |
| Launcher behind the sail (hold: raise or fold) | 7 | 7 |
| SLBM | 8 | 8 |
| Deep SLBM | 9 | 9 |
| Active sonar | F | F |
| Silent running | Q | Q |
| Towed array out, in, cut | H | H |
| Lock or unlock the suggested target | T | T |
| Next target | X | X |
| Previous target | Shift X | Shift X |
| Radio buoy | R | R |
| Radar plane | 0 | 0 |
| Helicopter: call or move | J | J |
| Helicopter: fly it | B | B |
| Fighter jet: call or fly | U | U |
| Fighter jet: move its patrol | Shift U | Shift U |
| Surface-to-air missile | K | K |
| Surface-to-air missiles by themselves | Shift K | Shift K |
| Boat board: rooms, damage, hatches | O (hatches only) | **O** |
| Submarine lights | none | **L** |
| Map | M | M |
| Strike plan | I | I |
| Look above or below the water | P | P |
| Ride along with a weapon, aircraft or mine | V | V |
| Back to your submarine | E | E |

### SeaScan and guided torpedo

| What it does | Today | Proposed |
| --- | --- | --- |
| Steer | Mouse (SeaScan), A, D (torpedo) | **Mouse / A, D** |
| Up | W / Space / ↑ | **Space** |
| Down | S / C / ↓ | **C** |
| Faster, slower (SeaScan making noise) | W, S | W, S |
| Sound like a submarine | N | N |
| Clear mines | Y | Y |
| Back to your submarine | E | E |
| Next weapon to follow | V | V |

### Helicopter

| What it does | Today | Proposed |
| --- | --- | --- |
| Forward | W | W |
| Back | S | S |
| Left | A | A |
| Right | D | D |
| Up | Space | Space |
| Down | C | C |
| Nose | Mouse | Mouse |
| Zoom in | none | **Right button** |
| Torpedo | Left button / 1 | Left button / 1 |
| Hellfire | 2 | 2 |
| Flares | by themselves | **3** |
| Door gun | Q | Q |
| Sonar down or up | F | F |
| Next target | X | X |
| Lock or unlock | T | T |
| Map | M | M |
| Ride along with a weapon | V (leaves the helicopter) | **V** |
| Back to your submarine | E / B | E / B |

### Fighter jet

| What it does | Today | Proposed |
| --- | --- | --- |
| Throttle up | W | W |
| Afterburner | Shift W | Shift W |
| Throttle down | S | S |
| Turn left | A | A |
| Turn right | D | D |
| Climb | Space | Space |
| Descend | C | C |
| Nose | Mouse | Mouse |
| Zoom in | none | **Right button** |
| Gun | Left button / 1 | Left button / 1 |
| Main weapon | 2 | 2 |
| Flares | F | **3** |
| Jammer | E | **4** |
| Heat-seeking missile | Q | Q |
| Radar sweep | none | **F** |
| Next target | X | X |
| Lock or unlock | T | T |
| Map | M | M |
| Ride along with a weapon | V | V |
| Back to your submarine | U | **E / U** |

### Destroyer (future)

| What it does | Today | Proposed |
| --- | --- | --- |
| Speed up a step | none | **W** |
| Slow down a step | none | **S** |
| Left | none | **A** |
| Right | none | **D** |
| Look and aim | none | **Mouse** |
| Zoom in | none | **Right button** |
| Main gun | none | **Left button / 1** |
| Torpedo rocket | none | **2** |
| Decoy | none | **3** |
| Depth charges | none | **5** |
| Close-in gun by itself | none | **Shift 6** |
| Surface-to-air missile | none | **K** |
| Helicopter: call or move | none | **J** |
| Quiet speed | none | **Q** |
| Active sonar | none | **F** |
| Towed array | none | **H** |
| Next target | none | **X** |
| Lock or unlock | none | **T** |
| Ship board | none | **O** |
| Lights | none | **L** |
| Map | none | **M** |
| Leave the ship | none | **E** |

### Watching

| What it does | Today | Proposed |
| --- | --- | --- |
| Fly | W, A, S, D | W, A, S, D |
| Up, down | Space, C | Space, C |
| Faster | Shift | Shift |
| Look | Mouse | Mouse |
| Zoom in | Right button | Right button |
| Speed, or distance while following | Wheel | Wheel |
| Next to follow | → | **X / →** |
| Previous to follow | ← | **Shift X / ←** |
| Follow what you look at | F / Left button | **T / Left button** |
| Through a player's eyes | Tab | Tab |
| Follow the newest weapon | V | V |
| Clear water | L | L |
| Names | N | N |
| Map | M | M |
| What the marks mean | O | O |
| Let go, or leave the player's eyes | E | E |

### Map and strike plan

| What it does | Today | Proposed |
| --- | --- | --- |
| Choose, aim or place | Left button | Left button |
| Take off, or stop choosing a place | Right button (only in the plan) | **Right button** |
| Send the followed torpedo here | Right button | **Shift Right button** |
| Zoom | Wheel | Wheel |
| Move the map | Middle button | **Drag** |
| How deep a Deep SLBM goes off | Wheel (zoom is Shift Wheel) | **Alt Wheel** |
| Route for the SeaScan | Shift Left button | Shift Left button |
| Cruise missile | 2 | 2 |
| Hypersonic | Shift 2 | Shift 2 |
| SLBM | 8 | 8 |
| Deep SLBM | 9 | 9 |
| All hit together | Y | Y |
| Aim at the target | L | **T** |
| Clear the plan | Backspace | Backspace |
| Start or call off the strike | Enter | Enter |
| Centre on yourself | none | **Home** |
| Show or hide kinds of marks | none | **N** |
| Close | M / I / Esc | **M / I** |

### On foot (future)

| What it does | Today | Proposed |
| --- | --- | --- |
| Walk | none | **W, A, S, D** |
| Run | none | **Shift** |
| Crouch, climb down | none | **C** |
| Climb up, step over | none | **Space** |
| Look | none | **Mouse** |
| Take a station, open, repair | none | **E** |
| Tool: patch, pump, extinguisher | none | **1, 2, 3** |
| Torch | none | **L** |
| Boat board | none | **O** |
| Map | none | **M** |
| Look from outside | none | **V** |

### Menus

| What it does | Today | Proposed |
| --- | --- | --- |
| Move | Tab | **Arrow keys / Tab** |
| Choose | Enter | **Enter / Space** |
| Back | Esc (only guide and pause menu) | **Esc** |
| Previous, next page | none | **Q, E** |
| Less, more | none | **←, →** |

## For building it

- One table (R12 in the cleanup roadmap): action, context, standard key. Game, buttons, hints, guide and settings all read it.
- Keys are stored by their place on the keyboard (`KeyboardEvent.code`) and shown with the letter of the player's own layout.
- Stored settings get a version number (R23), so that later changes don't lose a player's choices.
- Controllers fit in as another column of the same table.
