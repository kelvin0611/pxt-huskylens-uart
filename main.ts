/**
 * HuskyLens (V1) over UART for micro:bit.
 *
 * For robot cars whose only free port is a serial one (for example the Yahboom Tiny:bit's
 * TXD / RXD / GND / 5V port, which the micro:bit drives on P1 = send, P2 = receive).
 * Protocol: HUSKYLENS Protocol v0.5.1 (DFRobot) — packet 55 AA 11 <length> <command> <data…> <checksum>,
 * checksum = low byte of the sum of every byte before it, 16-bit values little-endian.
 */

enum HuskyLensAlgorithm {
    //% block="人臉辨識 face recognition"
    FaceRecognition = 0,
    //% block="物件追蹤 object tracking"
    ObjectTracking = 1,
    //% block="物件辨識 object recognition"
    ObjectRecognition = 2,
    //% block="巡線 line tracking"
    LineTracking = 3,
    //% block="顏色辨識 color recognition"
    ColorRecognition = 4,
    //% block="標籤辨識 tag recognition"
    TagRecognition = 5,
    //% block="物件分類 object classification"
    ObjectClassification = 6
}

enum HuskyLensBoxField {
    //% block="中心 X"
    XCenter = 0,
    //% block="中心 Y"
    YCenter = 1,
    //% block="闊度"
    Width = 2,
    //% block="高度"
    Height = 3,
    //% block="ID"
    ID = 4
}

//% color="#2F6DB5" icon="\uf030" block="HuskyLens 串口"
namespace huskylensUart {
    const HEADER_1 = 0x55
    const HEADER_2 = 0xaa
    const ADDRESS = 0x11
    const CMD_REQUEST = 0x20
    const CMD_KNOCK = 0x2c
    const CMD_ALGORITHM = 0x2d
    const RETURN_INFO = 0x29
    const RETURN_BLOCK = 0x2a
    const RETURN_OK = 0x2e
    const RETURN_BUSY = 0x3d

    const REPLY_TIMEOUT_MS = 200     // one reply packet
    const CONNECT_TIMEOUT_MS = 5000  // keep knocking this long before giving up
    const ALGORITHM_RETRIES = 5      // HuskyLens answers BUSY while it is still switching
    const RX_BUFFER_SIZE = 128       // info packet + several 16-byte block packets
    const FRAME_CENTRE_X = 160       // HuskyLens picture is 320 x 240
    const FRAME_CENTRE_Y = 120

    let connected = false
    let pending = pins.createBuffer(0)
    let boxes: number[][] = []       // each box: [x centre, y centre, width, height, ID]
    let learnedIds = 0

    function send(command: number, data: number[]): void {
        const packet = pins.createBuffer(6 + data.length)
        packet[0] = HEADER_1
        packet[1] = HEADER_2
        packet[2] = ADDRESS
        packet[3] = data.length
        packet[4] = command
        for (let i = 0; i < data.length; i++) {
            packet[5 + i] = data[i]
        }
        let sum = 0
        for (let i = 0; i < packet.length - 1; i++) {
            sum += packet[i]
        }
        packet[packet.length - 1] = sum & 0xff
        serial.writeBuffer(packet)
    }

    function dropUntilHeader(): void {
        let start = 0
        while (start + 1 < pending.length && !(pending[start] == HEADER_1 && pending[start + 1] == HEADER_2)) {
            start++
        }
        if (start > 0) {
            pending = pending.slice(start)
        }
    }

    // One complete packet from what has arrived so far, as [command, data…]; [] if not complete yet.
    // A packet with a wrong checksum is dropped and reported as [-1].
    function takePacket(): number[] {
        dropUntilHeader()
        if (pending.length < 6) {
            return []
        }
        const total = 6 + pending[3]
        if (pending.length < total) {
            return []
        }
        let sum = 0
        for (let i = 0; i < total - 1; i++) {
            sum += pending[i]
        }
        const packet = [pending[4]]
        for (let i = 5; i < total - 1; i++) {
            packet.push(pending[i])
        }
        const valid = (sum & 0xff) == pending[total - 1]
        pending = pending.slice(total)
        return valid ? packet : [-1]
    }

    // Waits for the next valid packet; [] on timeout.
    function readPacket(timeoutMs: number): number[] {
        const start = control.millis()
        while (control.millis() - start < timeoutMs) {
            const packet = takePacket()
            if (packet.length > 0 && packet[0] >= 0) {
                return packet
            }
            const chunk = serial.readBuffer(0)   // 0 = whatever has arrived, without waiting
            if (chunk.length > 0) {
                pending = pending.concat(chunk)
            } else {
                basic.pause(2)
            }
        }
        return []
    }

    function clearInput(): void {
        serial.readBuffer(0)
        pending = pins.createBuffer(0)
    }

    // 16-bit little-endian value at data offset `offset` of a packet [command, data…]
    function word(packet: number[], offset: number): number {
        return packet[1 + offset] | (packet[2 + offset] << 8)
    }

    /**
     * Send the micro:bit's serial port to HuskyLens and check it answers.
     * Set HuskyLens: General Settings → Protocol Type → UART 9600 (the same speed as here).
     * Afterwards the micro:bit can no longer print to the computer over USB.
     */
    //% block="HuskyLens 串口連接|發送 %tx|接收 %rx|速度 %baud"
    //% tx.defl=SerialPin.P1 rx.defl=SerialPin.P2 baud.defl=BaudRate.BaudRate9600
    //% weight=100
    export function connect(tx: SerialPin, rx: SerialPin, baud: BaudRate): void {
        serial.redirect(tx, rx, baud)
        serial.setRxBufferSize(RX_BUFFER_SIZE)
        connected = false
        const start = control.millis()
        while (!connected && control.millis() - start < CONNECT_TIMEOUT_MS) {
            clearInput()
            send(CMD_KNOCK, [])
            const reply = readPacket(REPLY_TIMEOUT_MS)
            connected = reply.length > 0 && reply[0] == RETURN_OK
        }
    }

    /** True if HuskyLens answered when connecting. */
    //% block="HuskyLens 已連接"
    //% weight=95
    export function isConnected(): boolean {
        return connected
    }

    /** Switch HuskyLens to an algorithm. */
    //% block="HuskyLens 轉做 %mode"
    //% weight=90
    export function switchAlgorithm(mode: HuskyLensAlgorithm): void {
        for (let attempt = 0; attempt < ALGORITHM_RETRIES; attempt++) {
            clearInput()
            send(CMD_ALGORITHM, [mode & 0xff, (mode >> 8) & 0xff])
            const reply = readPacket(REPLY_TIMEOUT_MS * 5)
            if (reply.length > 0 && reply[0] == RETURN_OK) {
                return
            }
            if (reply.length == 0 || reply[0] != RETURN_BUSY) {
                basic.pause(100)
            }
        }
    }

    /** Ask HuskyLens what it sees now. Read the results with the blocks below. */
    //% block="HuskyLens 讀取一次畫面"
    //% weight=85
    export function request(): void {
        boxes = []
        clearInput()
        send(CMD_REQUEST, [])
        const info = readPacket(REPLY_TIMEOUT_MS)
        if (info.length < 11 || info[0] != RETURN_INFO) {
            return
        }
        const count = word(info, 0)
        learnedIds = word(info, 2)
        for (let i = 0; i < count; i++) {
            const packet = readPacket(REPLY_TIMEOUT_MS)
            if (packet.length == 0) {
                return
            }
            if (packet[0] == RETURN_BLOCK && packet.length >= 11) {
                boxes.push([word(packet, 0), word(packet, 2), word(packet, 4), word(packet, 6), word(packet, 8)])
            }
        }
    }

    /** How many boxes HuskyLens saw in the last reading. */
    //% block="HuskyLens 見到方框數目"
    //% weight=80
    export function boxCount(): number {
        return boxes.length
    }

    /** ID of the box nearest the middle of the picture (0 = nothing learned seen). */
    //% block="HuskyLens 最近中間方框嘅 ID"
    //% weight=75
    export function centreId(): number {
        let best = 0
        let bestDistance = -1
        for (const box of boxes) {
            const dx = box[0] - FRAME_CENTRE_X
            const dy = box[1] - FRAME_CENTRE_Y
            const distance = dx * dx + dy * dy
            if (box[4] > 0 && (bestDistance < 0 || distance < bestDistance)) {
                best = box[4]
                bestDistance = distance
            }
        }
        return best
    }

    /** True if a box with this ID was in the last reading. */
    //% block="HuskyLens 見到 ID %id"
    //% id.defl=1
    //% weight=70
    export function seesId(id: number): boolean {
        for (const box of boxes) {
            if (box[4] == id) {
                return true
            }
        }
        return false
    }

    /** A value of box number `index` (1 = first box) from the last reading; -1 if there is no such box. */
    //% block="HuskyLens 第 %index 個方框嘅 %field"
    //% index.defl=1 index.min=1
    //% weight=65
    export function boxValue(index: number, field: HuskyLensBoxField): number {
        if (index < 1 || index > boxes.length) {
            return -1
        }
        return boxes[index - 1][field]
    }

    /** How many IDs HuskyLens has learned (from the last reading). */
    //% block="HuskyLens 已學 ID 數目"
    //% weight=60
    export function learnedIdCount(): number {
        return learnedIds
    }
}
