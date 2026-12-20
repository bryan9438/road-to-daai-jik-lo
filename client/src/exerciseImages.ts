// Exercise-form photos, one per exercise key. Owned build-time assets
// (see DATA-PLAN.md for sources); the same exercise on two days shares
// one photo.

import inclineDbPress from "./assets/exercises/incline-db-press.jpg";
import chestPressMachine from "./assets/exercises/chest-press-machine.jpg";
import wideLatPulldown from "./assets/exercises/wide-lat-pulldown.jpg";
import seatedCableRow from "./assets/exercises/seated-cable-row.jpg";
import lateralRaise from "./assets/exercises/lateral-raise.jpg";
import tricepsPushdown from "./assets/exercises/triceps-pushdown.jpg";
import preacherCurl from "./assets/exercises/preacher-curl.jpg";
import legPress from "./assets/exercises/leg-press.jpg";
import gobletSquat from "./assets/exercises/goblet-squat.jpg";
import seatedLegCurl from "./assets/exercises/seated-leg-curl.jpg";
import legExtension from "./assets/exercises/leg-extension.jpg";
import calfRaise from "./assets/exercises/calf-raise.jpg";
import captainsChairLegRaise from "./assets/exercises/captains-chair-leg-raise.jpg";
import machineShoulderPress from "./assets/exercises/machine-shoulder-press.jpg";
import inclineChestPress from "./assets/exercises/incline-chest-press.jpg";
import closeGripLatPulldown from "./assets/exercises/close-grip-lat-pulldown.jpg";
import seatedShoulderFly from "./assets/exercises/seated-shoulder-fly.jpg";
import facePull from "./assets/exercises/face-pull.jpg";
import ropeHammerCurl from "./assets/exercises/rope-hammer-curl.jpg";
import overheadCableExtension from "./assets/exercises/overhead-cable-extension.jpg";
import machineDip from "./assets/exercises/machine-dip.jpg";
import hipAbduction from "./assets/exercises/hip-abduction.jpg";
import plank from "./assets/exercises/plank.jpg";

export const EXERCISE_IMAGES: Record<string, string> = {
  "incline-db-press": inclineDbPress,
  "chest-press-machine": chestPressMachine,
  "wide-lat-pulldown": wideLatPulldown,
  "seated-cable-row": seatedCableRow,
  "lateral-raise": lateralRaise,
  "triceps-pushdown": tricepsPushdown,
  "preacher-curl": preacherCurl,
  "leg-press": legPress,
  "goblet-squat": gobletSquat,
  "seated-leg-curl": seatedLegCurl,
  "leg-extension": legExtension,
  "calf-raise": calfRaise,
  "captains-chair-leg-raise": captainsChairLegRaise,
  "machine-shoulder-press": machineShoulderPress,
  "incline-chest-press": inclineChestPress,
  "close-grip-lat-pulldown": closeGripLatPulldown,
  "seated-shoulder-fly": seatedShoulderFly,
  "face-pull": facePull,
  "rope-hammer-curl": ropeHammerCurl,
  "overhead-cable-extension": overheadCableExtension,
  "machine-dip": machineDip,
  "hip-abduction": hipAbduction,
  "plank": plank,
};
