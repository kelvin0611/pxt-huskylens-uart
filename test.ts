// Example: HuskyLens on the Yahboom Tiny:bit serial port (car TXD → HuskyLens R, car RXD → HuskyLens T).
// HuskyLens: General Settings → Protocol Type → UART 9600.
basic.showString("H")
huskylensUart.connect(SerialPin.P1, SerialPin.P2, BaudRate.BaudRate9600)
if (huskylensUart.isConnected()) {
    huskylensUart.switchAlgorithm(HuskyLensAlgorithm.FaceRecognition)
    basic.showIcon(IconNames.Yes)
} else {
    basic.showIcon(IconNames.No)
}

basic.forever(function () {
    huskylensUart.request()
    const id = huskylensUart.centreId()
    if (id > 0) {
        basic.showNumber(id)
    } else {
        basic.clearScreen()
    }
    basic.pause(200)
})
