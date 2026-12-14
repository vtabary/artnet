# Changelog

## [3.3.0](https://github.com/vtabary/artnet/compare/v3.2.0...v3.3.0) (2026-12-14)


### Features

* accept an object form in ArtNet.set() and ArtNet.trigger() ([1c6d649](https://github.com/vtabary/artnet/commit/1c6d64964a8f99d67f4cb9de52885ed805137f4d))
* add ArtNet.sync() to send an ArtSync packet ([dff1691](https://github.com/vtabary/artnet/commit/dff1691ac51e7ba580503bd00d44210127aa050f))
* allow ArtNetSocket.send() to send to another destination ([dff1691](https://github.com/vtabary/artnet/commit/dff1691ac51e7ba580503bd00d44210127aa050f))
* check the lengths given by the count fields of the received packets ([7d92ecd](https://github.com/vtabary/artnet/commit/7d92ecd275ad88c8e088599ed027a74e2d17595f))
* declare the universes sent as input ports in the poll replies ([dff1691](https://github.com/vtabary/artnet/commit/dff1691ac51e7ba580503bd00d44210127aa050f))
* emit the socket, parsing and background errors on an "error" event ([37fcc6e](https://github.com/vtabary/artnet/commit/37fcc6e13c42cc55a9a9e19adf98bed1ea15caf6))
* enhance error handling in ArtNetSocket and ArtNet classes ([13c6229](https://github.com/vtabary/artnet/commit/13c6229c66f71910a97bd266e5a8a976fd1ad671))
* export the ArtNetOptions, ArtNetEvents and ArtNetSocketEvents types ([1c6d649](https://github.com/vtabary/artnet/commit/1c6d64964a8f99d67f4cb9de52885ed805137f4d))
* number the DMX packets of each universe from 1 to 255 ([dff1691](https://github.com/vtabary/artnet/commit/dff1691ac51e7ba580503bd00d44210127aa050f))
* reply to the polls after a random delay of 1s at most ([bc3517a](https://github.com/vtabary/artnet/commit/bc3517a12cf792f4b9cdff420384cfadefbfa0d8))
* support the RDM and RDM_SUB packets ([7d92ecd](https://github.com/vtabary/artnet/commit/7d92ecd275ad88c8e088599ed027a74e2d17595f))
* support the TOD_REQUEST, TOD_DATA and TOD_CONTROL packets ([7d92ecd](https://github.com/vtabary/artnet/commit/7d92ecd275ad88c8e088599ed027a74e2d17595f))
* validate the received packets and export MalformedPacketError ([37fcc6e](https://github.com/vtabary/artnet/commit/37fcc6e13c42cc55a9a9e19adf98bed1ea15caf6))


### Bug Fixes

* add the final filler of POLL_REPLY and the spare bytes of DATA_REQUEST ([dff1691](https://github.com/vtabary/artnet/commit/dff1691ac51e7ba580503bd00d44210127aa050f))
* catch the failing refresh and throttled sends instead of unhandled rejections ([37fcc6e](https://github.com/vtabary/artnet/commit/37fcc6e13c42cc55a9a9e19adf98bed1ea15caf6))
* declare the 15 bits Port-Address support in the Status2 of the poll replies ([1093c36](https://github.com/vtabary/artnet/commit/1093c36e913471c1ee2e80599cfd3d78cc5d0c75))
* declare TIME_CODE_TYPE as a regular enum, usable with isolatedModules ([e28195f](https://github.com/vtabary/artnet/commit/e28195f4ba10438a2d6136f05cb36450ca94ce33))
* fill the NodeReport of the poll replies with a status and a counter ([1093c36](https://github.com/vtabary/artnet/commit/1093c36e913471c1ee2e80599cfd3d78cc5d0c75))
* null terminate the ArtDataReply payload ([e82b613](https://github.com/vtabary/artnet/commit/e82b6137256f238c3ade75771f5048760c66e063))
* read the missing fields of short packets from older protocol versions as 0 ([37fcc6e](https://github.com/vtabary/artnet/commit/37fcc6e13c42cc55a9a9e19adf98bed1ea15caf6))
* receive the messages of all the hosts, the host is only the destination ([dff1691](https://github.com/vtabary/artnet/commit/dff1691ac51e7ba580503bd00d44210127aa050f))
* rename the type field of ITimeCode to timeCodeType ([e28195f](https://github.com/vtabary/artnet/commit/e28195f4ba10438a2d6136f05cb36450ca94ce33))
* reply to a poll from the interface which received it only ([dff1691](https://github.com/vtabary/artnet/commit/dff1691ac51e7ba580503bd00d44210127aa050f))
* reply to a poll in Targeted Mode only for the universes in its range ([1093c36](https://github.com/vtabary/artnet/commit/1093c36e913471c1ee2e80599cfd3d78cc5d0c75))
* send the poll replies to the poll sender only, never in broadcast ([dff1691](https://github.com/vtabary/artnet/commit/dff1691ac51e7ba580503bd00d44210127aa050f))
* type the dmx event of ArtNet the same way in the emitter and the getter ([1c6d649](https://github.com/vtabary/artnet/commit/1c6d64964a8f99d67f4cb9de52885ed805137f4d))

## [3.2.0](https://github.com/vtabary/artnet/compare/v3.1.0...v3.2.0) (2026-12-14)


### Features

* add tests for ArtNetSocket and ArtNet functionality ([09eb766](https://github.com/vtabary/artnet/commit/09eb766d870aabb3043ac83d5f276888b71d0543))
* enhance ArtNetSocket and packet handling with improved socket management and string utilities ([02d407e](https://github.com/vtabary/artnet/commit/02d407e0368270de676919d3e2644635daecbb60))
* enhance package configuration and build process ([e8e865d](https://github.com/vtabary/artnet/commit/e8e865dfea8f9ecf56ec468dd5352d2ddd0f0153))


### Bug Fixes

* update README with installation instructions and usage examples ([09eb766](https://github.com/vtabary/artnet/commit/09eb766d870aabb3043ac83d5f276888b71d0543))
