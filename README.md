# Graphpaper — Image to TI-86

A small, dependency-free browser app that converts an image into a monochrome
preview sized to the TI-86 graph screen (128 × 64 pixels) and generates TI-86
BASIC source using horizontal `Line(` commands for adjacent dark pixels and
`Pxl-On(` for isolated pixels.

## Run it

Open `index.html` in a modern browser. Add an image by dropping it into the
upload area or choosing a file. Adjust the threshold, dithering, and inversion
controls, then copy or download the generated `.txt` program listing. Choose
**Draw Left to Right** to watch pixels draw across each row on the preview
screen. Use **Hide Preview** or **Show Preview** to collapse or restore the
preview area without affecting the generated program.

Images are processed locally in the browser; they are not uploaded.

## On the calculator

The generated listing is TI-86 BASIC source, not a calculator transfer file.
Create a program named `IMG` on a TI-86, enter the listing, and run it from the
home screen. The program clears the graph screen, sets the graph window to
0–127 horizontally and 0–63 vertically, then draws each horizontal run of dark
pixels with `Line(x1,y,x2,y)`. Single pixels use `Pxl-On(row,column)`. The
graph window is changed by the program to make line coordinates match the
128 × 64 screen.
