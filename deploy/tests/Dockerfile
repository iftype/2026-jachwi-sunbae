FROM amazonlinux:2023
RUN dnf install -y python3 jq tar gzip util-linux findutils nginx shadow-utils \
    java-21-amazon-corretto-devel logrotate systemd procps-ng diffutils \
    && dnf clean all
