/**
 * The generated API client, set up for the app. Every request goes through `guardedFetch`, so a
 * refused build stops (ADR-0015 section 5). Import the routes from here.
 *
 * A route does not throw. After a refusal, `result.error` is an `UpdateNeededError`: stop, do not
 * retry.
 */
import { client } from '@othertongue/api-client/client';
import { guardedFetch } from '../pwa/update-needed.svelte';

client.setConfig({ fetch: guardedFetch });

export * from '@othertongue/api-client';
