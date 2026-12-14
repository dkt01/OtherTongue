/**
 * The generated API client, set up for the app. Every request goes through `guardedFetch`, so a
 * refused build stops (ADR-0015 section 5). Import the routes from here.
 *
 * A route does not throw. On the first refusal, `result.response` is the 400 and `result.error` is
 * its body `{"error": "update_required"}`. On each later call, `result.error` is an
 * `UpdateNeededError` and there is no response. In both cases stop, do not retry.
 */
import { client } from '@othertongue/api-client/client';
import { guardedFetch } from '../pwa/update-needed.svelte';

client.setConfig({ fetch: guardedFetch });

export * from '@othertongue/api-client';
/** For a route that must stay out of the initial chunk (lib/review/load.ts). */
export { client };
