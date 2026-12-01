import test from "node:test";
import assert from "node:assert/strict";
import {canUsePrivateModels, modelAddresses} from "../server/model-network.ts";

test("a custom public model resolves directly without endpoint registration", async () => {
  const url = new URL("https://custom-models.example.test/compatible-mode/v1");
  const addresses = [{address:"8.8.8.8", family:4}, {address:"2606:4700::1111", family:6}];
  const resolve = async (host, options) => {
    assert.equal(host, url.hostname);
    assert.equal(options.all, true);
    return [...addresses, {address:"::ffff:127.0.0.1", family:6}];
  };
  assert.deepEqual(await modelAddresses(url, false, resolve), addresses);
  await assert.rejects(modelAddresses(new URL("http://8.8.8.8/v1"), false), /Use HTTPS/);
});

test("local and LAN models are accepted from direct local deployments", async () => {
  const request = (host, remoteAddress, headers = {}) => ({headers:{host, ...headers}, socket:{remoteAddress}});
  assert.equal(canUsePrivateModels(request("localhost:4175", "::ffff:127.0.0.1"), false), true);
  assert.equal(canUsePrivateModels(request("192.168.1.20:4175", "192.168.1.30"), false), true);
  assert.equal(canUsePrivateModels(request("app.example.test", "127.0.0.1"), false), false);
  assert.equal(canUsePrivateModels(request("localhost:4175", "127.0.0.1", {forwarded:"for=8.8.8.8"}), false), false);
  assert.equal(canUsePrivateModels(request("app.example.test", "8.8.8.8"), true), true);
  for (const address of ["127.0.0.1", "192.168.1.20", "[::1]", "[::ffff:192.168.1.20]"]) {
    const url = new URL("http://" + address + ":11434");
    assert.equal((await modelAddresses(url, true)).length, 1);
    await assert.rejects(modelAddresses(url, false), /local network/);
  }
});

test("reserved addresses stay blocked even with private model access", async () => {
  for (const address of ["169.254.169.254", "168.63.129.16", "[fd00:ec2::254]", "0.0.0.0", "[::]", "198.18.0.1"]) {
    await assert.rejects(modelAddresses(new URL("http://" + address), true), /reserved network/);
  }
  const fakeIpResolve = async () => [{address:"198.18.0.234", family:4}];
  assert.equal((await modelAddresses(new URL("https://api.deepseek.com/v1"), true, fakeIpResolve)).length, 1);
  await assert.rejects(modelAddresses(new URL("https://api.deepseek.com/v1"), false, fakeIpResolve), /reserved network/);
});
