# Graphpaper — Image to TI-86

A small, dependency-free browser app that converts an image into a monochrome
preview sized to the TI-86 graph screen (128 × 64 pixels) and generates TI-86
BASIC source using compact horizontal or vertical `Line(` commands for adjacent
dark pixels and `Pxl-On(` for isolated pixels.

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
`Xmin=0`, `Xmax=127`, `Xscl=1`, `Ymin=0`, `Ymax=63`, and `Yscl=1`, then draws
dark pixels in the direction that produces fewer runs using
`Line(x1,y1,x2,y2)`. Single pixels use `Pxl-On(row,column)`. The Help button
explains where to view these window values on the calculator.
