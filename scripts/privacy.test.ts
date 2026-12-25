import assert from "node:assert/strict";
import { test } from "node:test";
import { allowsAdvertising, allowsAnalytics, isAccountPrivacyNotice, isAdvertisingRegionAllowed, parsePrivacyPreferences, PRIVACY_VERSION } from "@/lib/privacy";

test("optional analytics requires the current explicit privacy preferences", () => {
  assert.equal(parsePrivacyPreferences(null), null);
  assert.equal(parsePrivacyPreferences("invalid"), null);
  assert.equal(parsePrivacyPreferences(JSON.stringify({ version: "old", analytics: true, advertising: true })), null);
  assert.equal(parsePrivacyPreferences(JSON.stringify({ version: PRIVACY_VERSION, analytics: true })), null);
  assert.deepEqual(parsePrivacyPreferences(JSON.stringify({ version: PRIVACY_VERSION, analytics: false, advertising: true })),
    { version: PRIVACY_VERSION, analytics: false, advertising: true });
});

test("private URLs and result query parameters are excluded from optional tags", () => {
  for (const path of ["/my-cat", "/my-cat/records", "/privacy", "/api/auth/kakao/callback", "/r/s2_TEST", "/admin"]) {
    assert.equal(allowsAnalytics(path), false);
    assert.equal(allowsAdvertising(path), false);
  }
  assert.equal(allowsAnalytics("/result", "?myCat=1"), false);
  assert.equal(allowsAnalytics("/result", "?sid=test"), false);
  assert.equal(allowsAnalytics("/step1"), true);
  assert.equal(allowsAdvertising("/step1"), false);
  assert.equal(allowsAdvertising("/"), true);
  assert.equal(allowsAdvertising("/foods/a"), true);
});

test("the current privacy notice and age confirmation are required for new authentication", () => {
  assert.equal(isAccountPrivacyNotice(null), false);
  assert.equal(isAccountPrivacyNotice({ version: PRIVACY_VERSION, ageConfirmed: false }), false);
  assert.equal(isAccountPrivacyNotice({ version: "old", ageConfirmed: true }), false);
  assert.equal(isAccountPrivacyNotice({ version: PRIVACY_VERSION, ageConfirmed: true }), true);
});

test("advertising fails closed without a supported country or in CMP-required regions", () => {
  for (const country of [null, "", "XX", "ZZ", "DE", "FR", "GB", "CH", "IS", "LI", "NO"]) {
    assert.equal(isAdvertisingRegionAllowed(country), false);
  }
  assert.equal(isAdvertisingRegionAllowed("KR"), true);
  assert.equal(isAdvertisingRegionAllowed("US"), true);
});
