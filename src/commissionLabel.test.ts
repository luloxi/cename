import { test } from "node:test";
import assert from "node:assert/strict";
import { artistHandle, commissionRole, commissionStatusLabel } from "./commissionLabel.ts";

const c = { collector: "GBUYER", artist: "GARTIST" };

test("roles", () => {
  assert.equal(commissionRole(["GBUYER"], c), "buyer");
  assert.equal(commissionRole(["GARTIST"], c), "artist");
  assert.equal(commissionRole([], c), "other");
});

test("status 0 names who has to act", () => {
  const a = artistHandle("kathonejo", "Katho");
  assert.equal(commissionStatusLabel(0, "buyer", a, "es"), "Esperando a @kathonejo");
  assert.equal(commissionStatusLabel(0, "artist", a, "es"), "Te toca responder");
  assert.equal(commissionStatusLabel(0, "other", a, "es"), "Esperando a @kathonejo");
  assert.equal(commissionStatusLabel(0, "buyer", a, "en"), "Waiting for @kathonejo");
  assert.equal(commissionStatusLabel(0, "artist", a, "en"), "Your turn to reply");
  assert.equal(artistHandle(undefined, "Katho"), "Katho");
});

test("later statuses stay role-aware", () => {
  assert.equal(commissionStatusLabel(2, "buyer", "@kathonejo", "es"), "Te toca revisar los bocetos");
  assert.equal(commissionStatusLabel(2, "artist", "@kathonejo", "es"), "Esperando la revisión de los bocetos");
  assert.equal(commissionStatusLabel(6, "buyer", "@kathonejo", "es"), "Completada");
  assert.equal(commissionStatusLabel(7, "artist", "@kathonejo", "es"), "Reembolsada");
});
