FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends chromium fonts-noto-cjk fonts-noto-color-emoji python3 python3-pil ca-certificates && rm -rf /var/lib/apt/lists/* \
 && useradd -u 10001 -m -s /usr/sbin/nologin render
COPY render.py /opt/render.py
USER 10001:10001
ENV HOME=/home/render
ENTRYPOINT ["python3","/opt/render.py"]
