# Spike OtherTongue-6l7.167. CPU-only TTS benchmark, linux/amd64 only.
# Build context: spikes/tts (see ../.dockerignore). No CI job builds or publishes it.
FROM python:3.11-slim-bookworm@sha256:ef56ae98435cc40d8a27020b0b32a9941515acd5840f0fba34858bb34dd362d1

ENV PIP_DISABLE_PIP_VERSION_CHECK=1 PIP_NO_CACHE_DIR=1

COPY bench/requirements.lock bench/nodeps.lock /tmp/
RUN pip install --require-hashes -r /tmp/requirements.lock \
    && pip install --require-hashes --no-deps --no-build-isolation -r /tmp/nodeps.lock \
    && rm /tmp/requirements.lock /tmp/nodeps.lock \
    && useradd --uid 10001 --user-group --no-create-home --shell /usr/sbin/nologin bench \
    && mkdir /models && chown 10001:10001 /models

COPY generate.py bench/bench.py bench/pins.json bench/recipes.json /app/

# The root filesystem is read-only at run time. Everything that writes goes to /tmp.
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 HOME=/tmp HF_HOME=/tmp/hf \
    HF_HUB_DISABLE_TELEMETRY=1 HF_HUB_DISABLE_XET=1 HF_HUB_DISABLE_PROGRESS_BARS=1 \
    NUMBA_CACHE_DIR=/tmp/numba MPLCONFIGDIR=/tmp/mpl

WORKDIR /app
USER 10001:10001
ENTRYPOINT ["python", "/app/bench.py"]
