export type Eip6963ProviderDetail = {
  info: {
    uuid: string;
    name: string;
    icon: string;
    rdns: string;
  };
  provider: any;
};

export type Eip6963AnnounceProviderEvent = CustomEvent<{
  detail: Eip6963ProviderDetail;
}>;
