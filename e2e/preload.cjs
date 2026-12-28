/**
 * Loaded with `NODE_OPTIONS=--require` in front of the app server under test.
 * The Razorpay SDK hard-codes its host, so this reroutes that one host to
 * `mock-services.mjs`. It also means a test run physically cannot reach the
 * real gateway, whatever keys happen to be in the environment.
 */
/* eslint-disable @typescript-eslint/no-require-imports -- `--require` only loads CommonJS. */
const http = require("node:http");
const https = require("node:https");

const port = Number(process.env.MOCK_PORT ?? 3299);
const realRequest = https.request;

https.request = function (options, ...rest) {
  const host = options?.hostname ?? options?.host;
  if (typeof host === "string" && host.includes("razorpay.com")) {
    return http.request(
      { ...options, protocol: "http:", hostname: "127.0.0.1", host: "127.0.0.1", port, agent: undefined, agents: undefined },
      ...rest
    );
  }
  return realRequest.call(this, options, ...rest);
};
