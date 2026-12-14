/**
 * An RDM unique identifier: 2 bytes of ESTA manufacturer code and 4 bytes of device id
 */
export type IUid = [number, number, number, number, number, number];

export const UID_LENGTH = 6;

/**
 * The RDM version supported by a device
 */
export enum RDM_VERSION {
  /**
   * Only supports RDM DRAFT V1.0
   */
  DRAFT = 0x00,
  /**
   * Supports RDM STANDARD V1.0
   */
  STANDARD = 0x01,
}

/**
 * The RDM command classes, as per the RDM specification (E1.20)
 */
export enum RDM_COMMAND_CLASS {
  GET = 0x20,
  GET_RESPONSE = 0x21,
  SET = 0x30,
  SET_RESPONSE = 0x31,
}
