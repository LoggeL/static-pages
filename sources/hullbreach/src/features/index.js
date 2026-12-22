import { Hazards } from './hazards.js';
import { Arrival } from './arrival.js';
import { Stations } from './stations.js';
import { Training } from './training.js';
import { Missions } from './missions.js';
import { Gadgets } from './gadgets.js';
import { Boarding } from './boarding.js';
import { Command } from './command.js';
import { Rts } from './rts.js';
import { Photo } from './photo.js';

/**
 * Everything on top of the plain ship battle plugs in here, so that game.js does not grow with every idea.
 * All hooks are optional; the order below is the order of the calls.
 *
 * constructor(game)       once at boot; game.ui exists, game.world does not
 * start(o, plan)          a battle has been set up: all ships of the plan exist, nothing was drawn yet
 * begin()                 the player left the briefing
 * step(dt)                after every simulation step of 1/60 s
 * event(name, data)       every simulation event, before game.js reacts to it
 * press(code)             a key went down; return true when it is used up
 * input(dt, i)            mouse and wheel of this frame { dx, dy, wheel }; return true to keep them from ship and fighter control
 * camera(camera, dt)      return true when the feature has placed the camera itself
 * present(dt)             every frame between props.begin() and props.end(): put instances, feed effects, move own meshes (dt is 0 while paused)
 * hud(H, dt)              every frame in battle, after the view H is filled and before the UI gets it
 * warm(on)                true: show everything once behind the loading screen so that shaders are ready; false: hide it again
 * end(stats)              the result is about to be shown; add to the figures of the end screen
 * clear()                 the battle is left; free meshes and forget everything
 */
export const FEATURES = [Arrival, Hazards, Stations, Training, Missions, Gadgets, Boarding, Command, Rts, Photo];
