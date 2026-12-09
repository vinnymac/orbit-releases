'use strict';

const assert = require('node:assert/strict');
const {setTimeout:delay} = require('node:timers/promises');
const {chromium} = require('playwright-core');

async function readMedia() {
  const peer = [...peers.values()][0]?.connection;
  if (!peer) return null;
  const stats = await peer.getStats();
  const records = [...stats.values()];
  const transport = records.find(record => record.type === 'transport' && record.selectedCandidatePairId);
  const pair = stats.get(transport?.selectedCandidatePairId);
  const local = stats.get(pair?.localCandidateId);
  const remote = stats.get(pair?.remoteCandidateId);
  const media = Object.fromEntries(['audio','video'].map(kind => {
    const sent = records.filter(row => row.type === 'outbound-rtp' && row.kind === kind);
    const received = records.filter(row => row.type === 'inbound-rtp' && row.kind === kind);
    const sum = (rows, field) => rows.reduce((total, row) => total + (row[field] || 0), 0);
    return [kind, {
      sent:sum(sent, 'packetsSent'), received:sum(received, 'packetsReceived'),
      ...(kind === 'video' && {decoded:sum(received, 'framesDecoded')})
    }];
  }));
  return {
    connection:peer.connectionState, ice:peer.iceConnectionState, gathering:peer.iceGatheringState,
    localType:local?.candidateType, remoteType:remote?.candidateType, transport:local?.relayProtocol,
    localRelayCandidates:records.filter(row => row.type === 'local-candidate' && row.candidateType === 'relay').length,
    remoteRelayCandidates:records.filter(row => row.type === 'remote-candidate' && row.candidateType === 'relay').length,
    errors:window.orbitProbeIceErrors.slice(0, 16), media
  };
}

async function run() {
  const invite = new URL(process.env.ORBIT_WAN_INVITE);
  const relay = process.env.ORBIT_WAN_RELAY;
  assert.ok(invite.protocol === 'https:' && !invite.username && !invite.password &&
    /^[a-z0-9-]+\.trycloudflare\.com$/.test(invite.hostname) &&
    invite.searchParams.has('room') && new URLSearchParams(invite.hash.slice(1)).has('password'));
  assert.ok(['udp','tls'].includes(relay));
  const browser = await chromium.launch({channel:'chrome', args:[
    '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding'
  ]});
  let stage = 'opening the test invite';
  try {
    const context = await browser.newContext({permissions:['camera','microphone']});
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    await page.addInitScript(() => {
      window.orbitProbeIceErrors = [];
      const Peer = window.RTCPeerConnection;
      window.RTCPeerConnection = class extends Peer {
        constructor(configuration) {
          super(configuration);
          this.addEventListener('icecandidateerror', event => window.orbitProbeIceErrors.push(event.errorCode));
        }
      };
    });
    await page.goto(invite.href, {waitUntil:'domcontentloaded'});
    assert.equal(await page.locator('#room-name').inputValue(), invite.searchParams.get('room'));
    assert.equal(await page.locator('#room-password').isVisible(), false);
    stage = 'enabling synthetic microphone and camera';
    await page.locator('#display-name').fill(process.env.GITHUB_ACTIONS ? 'WAN runner' : 'Orbit test peer');
    for (const slot of ['camera','mic']) {
      const toggle = page.locator('#preview-' + slot);
      if (await toggle.getAttribute('aria-pressed') !== 'true') await toggle.press('Enter');
      await page.locator('#preview-' + slot + '[aria-pressed=true]').waitFor();
    }
    stage = 'joining the room';
    await page.locator('#join-button').click();
    await page.locator('#room').waitFor();
    console.log('Joined the isolated room. Waiting for the other peer.');
    stage = 'checking two-way relayed audio and video';
    const deadline = Date.now() + 180000;
    let before, last;
    while (Date.now() < deadline) {
      const stats = await page.evaluate(readMedia);
      if (stats) last = stats;
      if (stats?.connection === 'connected' && stats.localType === 'relay' && stats.remoteType === 'relay' &&
          (relay === 'tls' ? ['tls','tcp'].includes(stats.transport) : stats.transport === 'udp') &&
          Object.values(stats.media).every(kind => Object.values(kind).every(count => count > 0))) {
        if (!before) before = stats;
        else if (['audio','video'].every(kind => Object.entries(stats.media[kind]).every(([field,count]) =>
          count > before.media[kind][field]))) {
          console.log(JSON.stringify({browser:browser.version(), before:before.media, after:stats}));
          await delay(12000);
          return;
        }
      }
      await delay(1000);
    }
    console.error(JSON.stringify(last));
    assert.fail('No advancing bidirectional relayed media');
  } catch {
    console.error('Public call verification failed while ' + stage + '.');
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

run().catch(() => {
  // Parsed URLs, browser errors and stacks can contain the one-use test password.
  console.error('The isolated public call did not pass. Check the last stage and sanitized media counters.');
  process.exitCode = 1;
});
