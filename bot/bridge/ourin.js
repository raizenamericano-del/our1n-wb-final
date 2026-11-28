// Bridge that preserves the original Ourin fork exports while observing its socket.
export * from 'ourin';
import { makeWASocket as originalSocket } from 'ourin';
import { pathToFileURL } from 'node:url';
const helper=await import(pathToFileURL(process.env.OURIN_WEB_HELPER).href);
export const makeWASocket=(...args)=>helper.attach(originalSocket(...args));
