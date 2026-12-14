# artnet

[![License][mit-badge]][mit-url]
[![NPM Version](https://img.shields.io/npm/v/%40vtabary%2Fartnet)](https://www.npmjs.com/package/@vtabary/artnet)
[![Node.js Package](https://github.com/vtabary/artnet/actions/workflows/build.yml/badge.svg)](https://github.com/vtabary/artnet/actions/workflows/build.yml)

> This is a [Node.js](http://nodejs.org) module that can be used to send ArtDMX packages to an [Art-Net](http://en.wikipedia.org/wiki/Art-Net) node.

Based on the work of [hobbyquaker](https://github.com/hobbyquaker/artnet)

## Installation

```bash
npm install @vtabary/artnet
```

The package is published as an ES module.

## Usage

> Universes and channels are 0 based: the DMX channel 1 is the channel `0`, the channel 2 is the channel `1`, ...

### Basic Art-Net behavior

The `ArtNet` class is an easy way to set DMX values and send trigger packets.

Set the DMX channel 1 to 255, then close the connection:

```typescript
import { ArtNet } from "@vtabary/artnet";

const artnet = new ArtNet({
  host: "172.16.23.15",
});

// Set the DMX channel 1 (channel 0) to 255
await artnet.set(0, 255);

await artnet.close();
```

Sending does not require to call `open()`: the sending socket is created on the first `set()` or `trigger()`.

The `set` method can set multiple channels at once. Use an array to set subsequent channels:

```typescript
// Set the channels 100, 101 and 102 to 10, 20 and 30
await artnet.set(100, [10, 20, 30]);
```

If you want to keep certain channels unchanged, set them to `null`:

```typescript
// Set the channel 50 to 255 and the channel 52 to 127, the channel 51 is unchanged
await artnet.set(50, [255, null, 127]);
```

You can omit the channel, it defaults to `0`:

```typescript
// Set the channel 0 to 255 and the channel 1 to 127
await artnet.set([255, 127]);
```

To use an other universe, give it before the channel:

```typescript
// Set the channel 0 of the universe 2 to 255
await artnet.set(2, 0, 255);
```

Additionally, you can send trigger macros to devices.

```typescript
// Send the key 3 with the subkey 1 to all the devices
await artnet.trigger(1, 3);

// Send the key 2 with the subkey 71 (the letter 'G') to the Art-Net devices responding to the OEM 0x6A6B
await artnet.trigger(0x6a6b, 71, 2);
```

This library throttles the maximum send rate to ~40Hz per universe. Unchanged data is refreshed every ~4s. The DMX packets of each universe are numbered from 1 to 255 (the `sequence` field), so that the receivers can put them back in order.

To output several universes at the same time on the nodes supporting it, send an ArtSync packet once the values of all the universes are set:

```typescript
await Promise.all([artnet.set(0, 0, 255), artnet.set(1, 0, 255)]);
await artnet.sync();
```

#### Receiving messages

Call `open()` to listen to the Art-Net messages on the network. Once opened, the `ArtNet` instance also replies to the `POLL` messages with `POLL_REPLY` messages, sent to the machine which sent the poll only (Art-Net 4 forbids to broadcast them). The reply describes the network interface which received the poll: the one whose sub-network contains the sender address, or the `iface` one when given. When no sub-network matches (e.g. a routed controller), the first external IPv4 interface is used. The replies declare the universes sent by `set()` as input ports: 4 universes of the same Net and Sub-Net per reply, with an additional reply for the next ones. The replies are sent after a random delay of 1s at most (see the `pollReplyDelay` option), cancelled by `close()`. In Targeted Mode, the `ArtNet` instance replies only when one of these universes is in the range of the poll. The `nodeReport` field counts the replies sent (`#0001 [0042] Power On Tests successful`).

```typescript
import { ArtNet } from "@vtabary/artnet";

const artnet = new ArtNet({});

// Every DMX message received
artnet.events.on("dmx", (message) => {
  console.log(message.universe, message.data);
});

// Every message received, parsed, with the raw packet
artnet.events.on("message", (message, packet) => {
  console.log(message.type, packet);
});

await artnet.open();
```

#### Errors

The errors of `set()`, `setFullUniverse()`, `trigger()` and `open()` are returned by their promise. The other errors can't be returned to a caller: socket errors once opened, packets that can't be read, failing poll replies, and failing sends in the background (the periodic refresh and the throttled sends). They are emitted on the `error` event:

```typescript
artnet.events.on("error", (error) => {
  console.error(error);
});
```

The `error` event is only emitted when a listener is registered: without one, these errors are ignored and the process does not crash.

The received packets are checked before being read:

- the data that does not start with the `Art-Net` header (another protocol on the same port) is ignored, without error;
- the packet types that are not supported (see below) are ignored, without error;
- an Art-Net packet too short for its type, or whose data length is wrong (more than the bytes received, or more than 512), is rejected with a `MalformedPacketError` on the `error` event;
- a shorter packet sent by a device using an older version of the protocol is accepted when its required fields are present: the missing fields are read as `0`.

```typescript
import { MalformedPacketError } from "@vtabary/artnet";

artnet.events.on("error", (error) => {
  if (error instanceof MalformedPacketError) {
    // a device sent an invalid packet
  }
});
```

#### Options

- `host`: the destination address of the sent messages, the received messages are not filtered by it (Default `"255.255.255.255"`)
- `port`: the destination and listening port (Default `6454`)
- `refresh`: millisecond interval for sending unchanged data to the Art-Net node (Default `4000`)
- `iface`: optional IP address to bind the UDP sockets to a specific network interface
- `sendAll`: always sends the full DMX universe instead of only the changed values (Default `false`)
- `nodeName`: the long name of the node in the poll replies, 63 characters maximum (Default `"Art Net device"`)
- `shortNodeName`: the short name of the node in the poll replies, 17 characters maximum (Default `"ArtNet device"`)
- `deviceStyle`: the style of the device in the poll replies, one of `DEVICE_STYLE` (Default `DEVICE_STYLE.NODE`)
- `pollReplyDelay`: the maximum delay before replying to a poll, in milliseconds. The reply is sent after a random delay up to this value, as recommended by Art-Net to avoid the bunching of the replies on large networks. `0` replies immediately (Default `1000`)

#### Methods

##### **set(** [ [ _uint15_ **universe** , ] _uint9_ **channel** , ] _uint8_ **value** **)**

##### **set(** [ [ _uint15_ **universe** , ] _uint9_ **channel** , ] _array[uint8 | null]_ **values** **)**

##### **set(** { _uint15_ **universe**? , _uint9_ **channel**? , _uint8 | array[uint8 | null]_ **values** } **)**

Every parameter except the value(s) is optional. If you supply a universe you need to supply the channel also.
Defaults: universe = 0, channel = 0

The object form names the parameters, so that a universe can be given without channel:

```typescript
await artnet.set({ universe: 2, values: [255, 127] });
```

Nothing is sent when no value changed. The channels out of the universe (above 511) are ignored.

Returns a promise resolved with `true`.

##### **setFullUniverse(** _uint15_ **universe** , _array[uint8 | null]_ **values** **)**

Sets the values of a universe starting from the channel 0.

##### **trigger(** [ [ _uint16_ **oem** , ] _uint8_ **subkey** , ] _uint8_ **key** **)**

##### **trigger(** { _uint16_ **oem**? , _uint8_ **subKey**? , _uint8_ **key** } **)**

Sends an Art-Net ArtTrigger packet. ArtTriggers are typically device specific and perform functions like starting and stopping shows.

Every parameter except the `key` is optional. If you supply an `oem`, you need to supply a `subkey` also, unless you use the object form: `trigger({ oem: 0x6a6b, key: 2 })`.

Defaults:

- `oem` = `0xFFFF`
- `subkey` = `0`

`trigger`s are NEVER throttled, as they are time sensitive. They are always sent immediately upon processing.

##### **sync( )**

Sends an ArtSync packet to the host. The nodes in synchronous mode output the DMX data received since the previous ArtSync at the same time. Call it once the `set()` promises have resolved: a value changed during the throttling (less than 25ms after the previous send of its universe) is sent later, after the ArtSync. Returns a promise.

##### **open( )**

Listens to the Art-Net messages and replies to the polls. Returns a promise.

##### **close( )**

Closes the connections and stops the refresh intervals. Returns a promise.

##### **setHost(** _string_ **host** **)**

Changes the destination of the sent messages after initialization. The received messages are not filtered by the host.

##### **setPort(** _number_ **port** **)**

Changes the Art-Net port after initialization.
Does not work when using the broadcast address `255.255.255.255`, nor once `open()` has been called.

### Art-Net socket

> A class to send and receive low level messages without any device specific behavior

```typescript
import { ArtNetSocket, OP_CODES, PRIORITY } from "@vtabary/artnet";

const socket = new ArtNetSocket({
  host: "127.0.0.1", // The destination IP or 255.255.255.255 for broadcast, "127.0.0.1" by default
  port: 6454, // 6454 by default
  // iface: "192.168.1.10", // Optional IP address of the network interface to use
});

socket.events.on("message", (message, packet, rinfo) => {
  // do something with the parsed message or the raw packet
  console.log(message, packet, rinfo.address);
});

// Listen to the messages
await socket.listen();

// Send a message
await socket.send({
  type: OP_CODES.POLL,
  flags: 0,
  diagPriority: PRIORITY.LOW,
});

await socket.close();
```

All the Art-Net messages received are emitted, whatever their source: the host is only the destination of the sent messages. To keep only the messages of some machines, filter them with `rinfo.address`. The packets that are not supported (see below) are ignored. The socket errors once listening, and the received packets that can't be read, are emitted on the `error` event, only when a listener is registered: `socket.events.on("error", (error) => { ... })`.

# Warning

Every supported packet is covered by build/parse tests, but only `POLL`, `POLL_REPLY`, `DMX` and `TRIGGER` have been tested with real devices.

The RDM packets (`TOD_REQUEST`, `TOD_DATA`, `TOD_CONTROL`, `RDM` and `RDM_SUB`) are built and read as defined by the Art-Net 4 specification, but the library does not act as an RDM controller nor as an RDM gateway: it does not reply to them, nor discover the devices. The content of the RDM messages carried by `RDM` (`rdmPacket`, without the DMX start code) is not decoded.

```typescript
import { ArtNetSocket, OP_CODES } from "@vtabary/artnet";

// Ask the Table of RDM Devices of the universe 0x0012
await socket.send({ type: OP_CODES.TOD_REQUEST, net: 0x00, addresses: [0x12] });

socket.events.on("message", (message) => {
  if (message.type === OP_CODES.TOD_DATA) {
    console.log(message.uids);
  }
});
```

# Not supported

- Firmware and UBEA upgrades messages
- Extended message types like `MEDIA*`, `DIRECTORY*`, `FILE*`, `VIDEO*` and `TIME_SYNC`

# Further Reading

- [Art-Net protocol specification](http://www.artisticlicence.com/WebSiteMaster/User%20Guides/art-net.pdf)

# License

The MIT License (MIT)

Copyright (c) 2014-2017 Sebastian Raff and Contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Credits

Art-Net™ Designed by and Copyright [Artistic Licence Holdings Ltd](http://www.artisticlicence.com/).

[mit-badge]: https://img.shields.io/badge/License-MIT-blue.svg?style=flat
[mit-url]: LICENSE
