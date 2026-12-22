# HuskyLens 串口 (UART) for micro:bit

A MakeCode extension that talks to **HuskyLens (V1)** over **UART (serial)** instead of I2C.
Use it when your robot car's only free port is a serial one — for example the
**Yahboom Tiny:bit** `TXD / RXD / GND / 5V` port (the micro:bit sends on **P1** and receives on **P2**).

> DFRobot's own extension (`pxt-DFRobot_HuskyLens`) supports I2C only.

## Add it in MakeCode

MakeCode → **Extensions** → paste:

```
https://github.com/Kelvin0611/pxt-huskylens-uart
```

## Wiring (Tiny:bit)

| Tiny:bit port | HuskyLens 4-pin (UART mode) |
|---|---|
| TXD | **R** (pin 2) |
| RXD | **T** (pin 1) |
| GND | **−** (pin 3) |
| 5V | **+** (pin 4) |

TX and RX cross over. Check the cable's pin order before plugging in: 5V on the wrong pin can damage the camera.
If nothing answers, try swapping TXD and RXD.

On HuskyLens: **General Settings → Protocol Type → UART 9600**.

## Blocks

| Block | What it does |
|---|---|
| `HuskyLens 串口連接 發送 P1 接收 P2 速度 9600` | Moves the micro:bit serial port to these pins and knocks for up to 5 s |
| `HuskyLens 已連接` | True if HuskyLens answered |
| `HuskyLens 轉做 (algorithm)` | Face recognition, object tracking, object recognition, line tracking, colour, tag, object classification |
| `HuskyLens 讀取一次畫面` | Asks HuskyLens what it sees now |
| `HuskyLens 最近中間方框嘅 ID` | ID of the box nearest the picture's centre (0 = nothing learned) |
| `HuskyLens 見到 ID n` | True if that ID was seen |
| `HuskyLens 第 n 個方框嘅 (X / Y / 闊度 / 高度 / ID)` | One value of box n (−1 if none) |
| `HuskyLens 見到方框數目`, `HuskyLens 已學 ID 數目` | Counts from the last reading |

## Example

```blocks
huskylensUart.connect(SerialPin.P1, SerialPin.P2, BaudRate.BaudRate9600)
huskylensUart.switchAlgorithm(HuskyLensAlgorithm.FaceRecognition)
basic.forever(function () {
    huskylensUart.request()
    basic.showNumber(huskylensUart.centreId())
})
```

## Notes

- After connecting, the micro:bit's serial port belongs to HuskyLens, so it can no longer print to the computer over USB.
- Protocol: HUSKYLENS Protocol v0.5.1 (DFRobot): `55 AA 11 <length> <command> <data> <checksum>`.
- Status: compiles in MakeCode; **not yet tested on hardware**.

## License

MIT

#### Metadata (used for search, rendering)

* for PXT/microbit
<script src="https://makecode.com/gh-pages-embed.js"></script><script>makeCodeRender("{{ site.makecode.home_url }}", "{{ site.github.owner_name }}/{{ site.github.repository_name }}");</script>
