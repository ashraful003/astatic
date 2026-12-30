import test from 'node:test';
import assert from 'node:assert/strict';
import {placeNames} from './weather.service';

test('weather looks the clinic up by the towns in its address, then by its time zone',()=>{
 // house numbers and post codes are left out; the last parts of an address are tried first
 assert.deepEqual(placeNames('House 12, Road 5, Gulshan-1, Dhaka 1212, Bangladesh','Asia/Dhaka'),['Bangladesh','Dhaka','Gulshan','Road','House']);
 assert.deepEqual(placeNames('12 High St\nLeicester LE1 1AA','Europe/London'),['Leicester','High St','London']);
 // no address: the time zone's city
 assert.deepEqual(placeNames('','Asia/Dhaka'),['Dhaka']);
 assert.deepEqual(placeNames('','America/New_York'),['New York']);
 // nothing to go on
 assert.deepEqual(placeNames('','UTC'),[]);
});
