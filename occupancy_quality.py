"""Flag observed, near-constant hour-long intervals without deleting raw data."""

from collections import deque


def stagnant_intervals(points, duration_seconds=3600, variation_limit=3, maximum_gap_seconds=390):
    """Find >=1-hour spans with max(count)-min(count)<3; reset at long gaps.

    Input is sorted, unique (seconds, count) observations from one local day.
    This indicates suspected closure/stagnation, not a verified closure.
    """
    minimum, maximum = deque(), deque()
    left = 0
    intervals = []
    for right, (second, count) in enumerate(points):
        if right and second - points[right - 1][0] > maximum_gap_seconds:
            left = right
            minimum.clear()
            maximum.clear()
        while minimum and points[minimum[-1]][1] >= count:
            minimum.pop()
        while maximum and points[maximum[-1]][1] <= count:
            maximum.pop()
        minimum.append(right)
        maximum.append(right)
        while points[maximum[0]][1] - points[minimum[0]][1] >= variation_limit:
            left += 1
            while minimum[0] < left:
                minimum.popleft()
            while maximum[0] < left:
                maximum.popleft()
        start = points[left][0]
        if second - start >= duration_seconds:
            if intervals and start <= intervals[-1][1]:
                intervals[-1] = (intervals[-1][0], second)
            else:
                intervals.append((start, second))
    return intervals
