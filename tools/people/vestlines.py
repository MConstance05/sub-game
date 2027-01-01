# vestlines.py: where the vest is cut and sewn: used to shape it (gear.py) and to paint its stitches (paint.py). Points in, metres out
import numpy as np
def armhole(p): q = np.abs(p[:, 0]); return np.hypot((q - .216) / np.where(q < .216, .066, .09), (p[:, 2] - 1.335) / np.where(p[:, 2] < 1.335, .100, .125)) - 1
def neck(p): f = p[:, 1] < .0; zc = np.where(f, 1.500, 1.535); return np.maximum(np.hypot(p[:, 0] / np.where(f, .072, .082), (p[:, 2] - zc) / np.where(f, .092, .052)) - 1, zc * 0 - 1)
def hem(p): return p[:, 2] - (1.050 + .006 * np.cos(p[:, 0] * 14))
def edge(p): return np.minimum(np.minimum(armhole(p) * .08, neck(p) * .07), hem(p))  # how far inside the outline
def seams(p):  # distance to the nearest seam between two panels
    ax, z = np.abs(p[:, 0]), p[:, 2]; front = p[:, 1] < -.015; side = np.abs(ax - np.interp(z, [1.05, 1.25, 1.45], [.128, .130, .118])); d = np.where(front, np.abs(ax - .026), 9.); d = np.minimum(d, np.where(z < 1.335, side, 9.)); d = np.minimum(d, np.abs(z - np.where(front, 1.342, 1.372) - .10 * np.maximum(ax - .02, 0) * np.where(front, -1, 0))); return np.minimum(d, np.where(ax > .118, np.abs(z - 1.085), 9.))
