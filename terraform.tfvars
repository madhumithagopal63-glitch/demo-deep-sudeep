subscription_id     = "44d80e79-9051-4a78-b819-ed7e1db15997"
resource_group_name = "RG-Birlasoft12"

location = "Central India"

vnet_name = "ITTech-VNet"

vnet_address_space = [
  "10.10.0.0/16"
]

subnet_name = "ITTech-Subnet"

subnet_address_prefixes = [
  "10.10.1.0/24"
]

nsg_name = "ITTech-Web-NSG"

vm_name = "ITTech-Web-VM"

vm_size = "Standard_B2s_v2"

admin_username = "azureuser"

admin_ip_cidr = "203.0.113.25/32"

ssh_public_key_path = "~/.ssh/id_rsa.pub"

tags = {
  Environment = "Development"
  Project     = "ITTech-Website"
  ManagedBy   = "Terraform"
}