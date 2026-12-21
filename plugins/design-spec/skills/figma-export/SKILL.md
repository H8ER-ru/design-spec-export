---
name: figma-export
description: Start the local receiver and walk the user through exporting Figma frames with the Design Spec Export plugin into design-specs/.
argument-hint: "[task] [figma link]"
disable-model-invocation: true
---

# Export frames from Figma

Arguments: $ARGUMENTS (optional task name such as `DEV-123`, optional Figma link).

1. Start `npx -y design-spec-export receive` **in the background** from the project root. If it says the port is busy,
   a receiver is already running: keep going.
2. Tell the user, briefly:
   - In Figma Desktop open Plugins → Design Spec Export
     (not installed yet: see `/design-spec:setup`).
   - Task: the task name (letters, digits, `-`, `_`). Use the one from the arguments if given.
   - Paste the frame link (right click on the frame → Copy link to selection) and press "Export by link",
     or leave the link empty, select frames and press "Export selection".
   - The plugin dot turns green when it sees the receiver.
3. When the user says it is done, list what arrived: `npx -y design-spec-export find '<link>'` for a link,
   otherwise look at `design-specs/<task>/`. Show the frame folders and their sizes from `spec.json` (`root.w × root.h`).
4. Remind them to set `url` in each new `check.json` before running a check, or offer to do it.
5. Stop the receiver when no more exports are expected.
