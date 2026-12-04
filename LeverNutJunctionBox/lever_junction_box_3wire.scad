// =====================================================================
//  Inline junction box for 3 x HTCELLE 1-in/1-out lever connectors
//  Free-hanging, cord strain relief clamped by the lid, M3 hardware.
//  Units: mm.   Print: PETG, 0.2 mm layers, 4 walls, 25%+ infill.
//
//  part = "base"        -> base, print-ready (flat bottom on bed)
//  part = "lid"         -> lid,  print-ready (flipped, top on bed)
//  part = "assembly"    -> preview with dummy connectors + cord
// =====================================================================

part = "assembly";

// ---------------- measured parts ----------------
conn_L   = 40.1;   // connector length, levers closed (measured 40.07)
conn_W   = 9.84;   // connector widest point (measured 9.84; body 8.53)
conn_H   = 14.41;  // connector height, levers closed (measured 14.41)
n_conn   = 3;      // number of conductors / connectors
cord_d   = 7.85;   // cord jacket outside diameter (measured)

// ---------------- fit / tuning ----------------
fit_L      = 0.4;    // per-end clearance around connector length
fit_W      = 0.23;   // per-side clearance around connector width
top_clr    = 0.7;    // gap between connector top and lid ceiling
cord_r     = 3.95;   // clamp channel radius (cord is 3.925)
tooth_r    = 3.35;   // radius at tooth tips -> ~0.6 mm bite per side
                     //   bigger = looser grip, smaller = tighter grip

// ---------------- box geometry ----------------
wall      = 3.0;
floor_t   = 2.0;
top_t     = 2.0;
divider_t = 1.6;
rib_h     = 6.0;     // height of pocket dividers / end stops
stop_t    = 1.6;     // end-stop thickness
wire_gap  = 5.0;     // slot in end stops for the conductor
fan_len   = 12.0;    // room for conductors to fan out from the jacket
clamp_L   = 14.0;    // length of each strain-relief clamp block
split_z   = 6.5;     // base/lid parting line = cord centre height
lip_t     = 1.4;     // alignment lip on base side walls
lip_h     = 2.5;
lip_clr   = 0.2;
corner_r  = 3.0;

// ---------------- hardware (M3 socket head + nut) ----------------
screw_r      = 1.7;    // M3 clearance
head_r       = 3.1;    // M3 socket head 5.5 dia + clearance
head_h       = 3.1;
nut_af       = 5.7;    // M3 nut 5.5 across flats + clearance
nut_h        = 3.2;    // pocket depth (nut is 2.4, sits recessed)
screw_y      = 11.5;   // screws flank the cord at +/- this

// ---------------- derived ----------------
pocket_L  = conn_L + 2*fit_L;
pocket_W  = conn_W + 2*fit_W;
inner_W   = n_conn*pocket_W + (n_conn-1)*divider_t;
W         = inner_W + 2*wall;
cavity_L  = pocket_L + 2*(stop_t + 0.4) + 2*fan_len;
L         = cavity_L + 2*clamp_L;
inner_top = floor_t + conn_H + top_clr;
H         = inner_top + top_t;
screw_x   = cavity_L/2 + clamp_L/2;

$fn = 64;
echo(str("Box outside: ", L, " x ", W, " x ", H, " mm"));
echo(str("Screw: M3 x 16 (", H - head_h, " mm grip)"));

function pocket_y(i) = -inner_W/2 + pocket_W/2 + i*(pocket_W + divider_t);

// ---------------------------------------------------------------------
module outline(h) {
    linear_extrude(h)
        offset(r = corner_r) square([L - 2*corner_r, W - 2*corner_r], center = true);
}

// Cord channel with gripping teeth and a flared mouth, for one end (+X).
module cord_channel_end() {
    len = clamp_L + 2;
    r = cord_r; t = tooth_r;
    translate([cavity_L/2 - 1, 0, split_z])
        rotate([0, 90, 0])
            rotate_extrude($fn = 72)
                polygon([[0,0],[r,0],[r,2],[t,3],[r,4],[r,5],[t,6],[r,7],
                         [r,8],[t,9],[r,10],[r,len-2.5],[r+1.5,len],[0,len]]);
}
module cord_channels() { cord_channel_end(); mirror([1,0,0]) cord_channel_end(); }

module screw_positions() {
    for (sx = [-1, 1], sy = [-1, 1]) translate([sx*screw_x, sy*screw_y, 0]) children();
}

module cavity(z0, z1) {
    translate([-cavity_L/2, -inner_W/2, z0]) cube([cavity_L, inner_W, z1 - z0]);
}

// ---------------------------------------------------------------------
module base() {
    difference() {
        union() {
            outline(split_z);
            // alignment lips on the inside of the side walls
            for (s = [-1, 1])
                translate([-cavity_L/2, s > 0 ? inner_W/2 : -inner_W/2 - lip_t, split_z - 0.01])
                    cube([cavity_L, lip_t, lip_h]);
        }
        cavity(floor_t, 100);
        cord_channels();
        screw_positions() {
            translate([0,0,-1]) cylinder(r = screw_r, h = 100);
            // captive nut from underneath
            translate([0,0,-1]) rotate([0,0,30])
                cylinder(r = nut_af/sqrt(3), h = nut_h + 1, $fn = 6);
        }
    }
    // pocket dividers
    for (i = [1 : n_conn - 1])
        translate([-pocket_L/2, -inner_W/2 + i*pocket_W + (i-1)*divider_t, floor_t - 0.01])
            cube([pocket_L, divider_t, rib_h]);
    // end stops with a slot for the conductor
    for (i = [0 : n_conn - 1], sx = [-1, 1], sy = [-1, 1]) {
        seg = (pocket_W - wire_gap)/2;
        translate([sx > 0 ? pocket_L/2 : -pocket_L/2 - stop_t,
                   pocket_y(i) + (sy > 0 ? wire_gap/2 : -pocket_W/2),
                   floor_t - 0.01])
            cube([stop_t, seg, rib_h]);
    }
}

module lid() {
    difference() {
        translate([0, 0, split_z]) outline(H - split_z);
        cavity(split_z - 1, inner_top);
        // rebate that receives the base lips
        for (s = [-1, 1])
            translate([-cavity_L/2 - lip_clr,
                       s > 0 ? inner_W/2 - 0.01 : -inner_W/2 - lip_t - lip_clr,
                       split_z - 1])
                cube([cavity_L + 2*lip_clr, lip_t + lip_clr + 0.01, lip_h + lip_clr + 1]);
        cord_channels();
        screw_positions() {
            translate([0,0,-1]) cylinder(r = screw_r, h = 100);
            translate([0,0,H - head_h]) cylinder(r = head_r, h = 10);
        }
    }
}

// ---------------------------------------------------------------------
module dummy_connector() {
    color("lightgray") translate([-conn_L/2, -8.53/2, 0]) cube([conn_L, 8.53, conn_H - 1.5]);
    color("orange") for (sx = [-1, 1])
        translate([sx > 0 ? 3 : -conn_L/2 + 1, -2.5, conn_H - 3]) cube([conn_L/2 - 4, 5, 3]);
}

if (part == "base") base();
else if (part == "lid") translate([0, 0, H]) rotate([180, 0, 0]) lid();
else {
    color("SteelBlue") base();
    for (i = [0 : n_conn - 1]) translate([0, pocket_y(i), floor_t]) dummy_connector();
    color("black") for (sx = [-1, 1])
        translate([sx > 0 ? cavity_L/2 - 4 : -L/2 - 20, 0, split_z])
            rotate([0, 90, 0]) cylinder(d = cord_d, h = L/2 - cavity_L/2 + 24);
    color("LightSkyBlue", 0.45) translate([0, 0, 25]) lid();
}
