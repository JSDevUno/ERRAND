#!/bin/sh
sed 's#maestro test eval/tour.yaml#maestro test e2e/android/journey.yaml#' eval/tour.sh | sh
